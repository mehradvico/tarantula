import {randomUUID} from 'node:crypto'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent,type H3Event} from 'h3'
import {readBiState,mutateBiState,biSystemEvent} from './biState.ts'
import {biPrincipal} from './biAccess.ts'
import {executeBiContent} from './biExecution.ts'
import {mailBiDelivery} from './biScheduledMail.ts'
import {biContentFingerprint} from './biFingerprint.ts'
import {biDefinition} from './biContent.ts'
import {nextSubscriptionAt} from '../../shared/bi/subscriptionTime.ts'
import type {BiSubscription} from '../../shared/bi/types.ts'
function sameSubscription(left:BiSubscription,right:BiSubscription){return left.id===right.id&&left.enabled===right.enabled&&left.nextAt===right.nextAt&&left.kind===right.kind&&left.contentId===right.contentId&&left.owner===right.owner&&left.frequency===right.frequency&&left.hour===right.hour&&(left.timeZone??'UTC')===(right.timeZone??'UTC')&&JSON.stringify(left.emailTo??[])===JSON.stringify(right.emailTo??[])}
export async function checkBiSubscriptions(root:H3Event,signal:AbortSignal){
 const state=await readBiState(root),now=Date.now(),due=state.subscriptions.filter(row=>row.enabled&&Date.parse(row.nextAt)<=now).slice(0,2)
 for(const job of due){if(signal.aborted)return
  const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request),event=biSystemEvent(createEvent(request,response),job.owner)
  let delivery:Awaited<ReturnType<typeof executeBiContent>>|undefined,scope='',failure='',fingerprint='',deliveryId=''
  try{scope=(await biPrincipal(event)).scope;fingerprint=await biContentFingerprint(event,job.kind,job.contentId);delivery=await executeBiContent(event,job.kind,job.contentId,{signal})}catch(error){failure=(error as {statusMessage?:string}).statusMessage??'bi_subscription_unavailable'}finally{socket.destroy()}
  if(signal.aborted)return
  // Current CAS + due-marker recheck prevents duplicate delivery or revival after delete/disable/edit.
  const latest=await readBiState(root),current=latest.subscriptions.find(row=>row.id===job.id)
  if(!current||!current.enabled||!sameSubscription(current,job))continue
  try{await mutateBiState(event,latest.version,'subscription.deliver',async workspace=>{
   if(delivery){const principal=await biPrincipal(event),definition=await biDefinition(event,job.kind,job.contentId);if(principal.scope!==scope||(definition.version??1)!==delivery.version||await biContentFingerprint(event,job.kind,job.contentId)!==fingerprint)throw createError({statusCode:409,statusMessage:'bi_version_conflict'})}
   const pending=workspace.subscriptions.find(row=>row.id===job.id)
   if(!pending||!pending.enabled||!sameSubscription(pending,job))throw createError({statusCode:409,statusMessage:'bi_version_conflict'})
   const at=new Date().toISOString()
   pending.nextAt=nextSubscriptionAt(pending,new Date(at),true);pending.lastRun=at;pending.lastError=failure||undefined
   if(delivery){
    const first=delivery.tables[0]!.table,preview={...first,rows:first.rows.slice(0,10),truncated:first.truncated||first.rows.length>10}
    if(Buffer.byteLength(JSON.stringify(preview),'utf8')>65536){preview.rows=[];preview.truncated=true}
    deliveryId=randomUUID();workspace.inbox=[...workspace.inbox,{id:deliveryId,subscriptionId:job.id,owner:job.owner,createdAt:at,title:delivery.title,rows:delivery.tables.reduce((sum,item)=>sum+item.table.rows.length,0),truncated:delivery.tables.some(item=>item.table.truncated),preview,read:false,scope,contentVersion:delivery.version,...(job.emailTo?.length?{email:{to:job.emailTo,status:'pending' as const,fingerprint}}:{})}].slice(-100)
   }
   return undefined
  })
   if(delivery&&deliveryId&&job.emailTo?.length)await mailBiDelivery(event,deliveryId,delivery,signal)
  }catch(error){if((error as {statusCode?:number}).statusCode!==409)throw error}
 }
}
