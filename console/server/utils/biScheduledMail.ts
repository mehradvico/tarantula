import {onBiPolicyChange} from './biRevocation.ts'
import type {H3Event} from 'h3'
import {readBiState,mutateBiState} from './biState.ts'
import {biPrincipal,requireBiRole} from './biAccess.ts'
import {biContentFingerprint} from './biFingerprint.ts'
import {biDefinition} from './biContent.ts'
import {xlsxBiResult} from './biExport.ts'
import {biMailReady,biMailTargets,sendBiMail} from './biMail.ts'
import type {BiRunResult} from './biExecution.ts'
/** A persisted 'sending' marker is never retried automatically after process loss. */
export async function mailBiDelivery(event:H3Event,id:string,result:BiRunResult,externalSignal:AbortSignal){
 const controller=new AbortController(),abort=()=>controller.abort(),unregister=onBiPolicyChange(abort),signal=controller.signal;externalSignal.addEventListener('abort',abort,{once:true});if(externalSignal.aborted)abort()
 let attempted=false,claimed=false
 async function valid(){
  requireBiRole(await biPrincipal(event),'owner');const state=await readBiState(event),item=state.inbox.find(row=>row.id===id),job=state.subscriptions.find(row=>row.id===item?.subscriptionId)
  if(!item?.email||!job?.enabled||job.owner!==item.owner||JSON.stringify(job.emailTo??[])!==JSON.stringify(item.email.to)||(await biPrincipal(event)).scope!==item.scope||((await biDefinition(event,job.kind,job.contentId)).version??1)!==item.contentVersion||await biContentFingerprint(event,job.kind,job.contentId)!==item.email.fingerprint)throw Error('delivery_scope_changed')
  const latest=await readBiState(event);if(latest.version!==state.version)throw Error('delivery_scope_changed')
  biMailTargets(item.email.to);return {state,item}
 }
 try{
  if(!biMailReady()||signal.aborted)throw Error('delivery_disabled')
  const bytes=xlsxBiResult(result,'fa');if(bytes.length>512*1024)throw Error('delivery_attachment_limit')
  const current=await valid()
  await mutateBiState(event,current.state.version,'subscription.email.claim',state=>{const item=state.inbox.find(row=>row.id===id);if(item?.email?.status!=='pending')throw Error('already_claimed');item.email.status='sending'});claimed=true
  const checked=await valid();if(signal.aborted)throw Error('delivery_cancelled')
  attempted=true;const accepted=await sendBiMail(checked.item.email!.to,result.title,bytes,signal),latest=await readBiState(event)
  await mutateBiState(event,latest.version,'subscription.email.result',state=>{const item=state.inbox.find(row=>row.id===id);if(item?.email?.status==='sending')item.email.status=accepted?'accepted':'failed'})
 }catch{
  const latest=await readBiState(event)
  try{await mutateBiState(event,latest.version,'subscription.email.stopped',state=>{const item=state.inbox.find(row=>row.id===id);if(item?.email&&(claimed?item.email.status==='sending':item.email.status==='pending'))item.email.status=attempted?'unknown':'blocked'})}catch{}
 }finally{unregister();externalSignal.removeEventListener('abort',abort);controller.abort()}
}
