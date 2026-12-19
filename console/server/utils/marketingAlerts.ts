import {randomUUID} from 'node:crypto'
import {dirname,resolve} from 'node:path'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent,type H3Event} from 'h3'
import {biPrincipal,requireBiRole} from './biAccess.ts'
import {biAuditKey,biActorUid,biSystemEvent} from './biState.ts'
import {readDefinitions,updateDefinitions} from './projectDefinitions.ts'
import {readMarketingSavedRaw} from './marketingSaved.ts'
import {resolveSavedMarketingFilters} from '../../shared/marketing/saved.ts'
import {runMarketingReport,assertMarketingScope,marketingScope} from './marketingReport.ts'
import {holdBiWork} from './biWork.ts'
import {recordBiRead} from './biReadAudit.ts'
import {sendAlertWebhook,webhookStatus} from './alertWebhook.ts'
import {emptyMarketingAlertState,validateMarketingAlertState,parseMarketingAlertSpec,marketingAlertDue,marketingAlertSample,observeMarketingAlert,processMarketingAlertDeliveryBatch,alertId,type MarketingAlertState,type MarketingAlertRule,type MarketingAlertNotice} from '../../shared/marketing/alerts.ts'
const running=new Set<string>()
function fail(code:number,message:string){return createError({statusCode:code,statusMessage:message})}
function location(event:H3Event){const config=useRuntimeConfig(event),file=resolve(dirname(String(config.reportsFile)),'marketing-alerts.json'),project=String(config.projectId),key=biAuditKey(event);if(key.length<32)throw fail(503,'marketing_alert_audit_unavailable');return {file,project,key,guard:file+'\0'+project}}
function parse(rows:unknown[]){if(!rows.length)return emptyMarketingAlertState();if(rows.length!==1)throw fail(503,'marketing_alert_store_invalid');try{return validateMarketingAlertState(rows[0])}catch{throw fail(503,'marketing_alert_store_invalid')}}
async function owner(event:H3Event,uid?:number){const principal=await biPrincipal(event);requireBiRole(principal,'owner');if(uid!==undefined&&principal.uid!==uid)throw fail(403,'marketing_alert_owner_changed');return principal}
export function marketingAlertOwnerEvent(uid:number){const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request);request.method='POST';const event=biSystemEvent(createEvent(request,response),uid);return {event,close:()=>socket.destroy()}}
export async function readMarketingAlertsRaw(event:H3Event){const {file,project,key}=location(event);return parse(await readDefinitions<unknown>(file,project,{key,required:true}))}
async function change<T>(event:H3Event,action:(state:MarketingAlertState)=>Promise<T>|T){const {file,project,key}=location(event);return updateDefinitions<unknown,T>(file,project,async rows=>{await owner(event);const state=parse(rows),result=await action(state);state.version++;validateMarketingAlertState(state);await owner(event);return {rows:[state],result}},{key,uid:biActorUid(event),action:'marketing.alerts:'+event.method.toLowerCase()})}
async function saved(event:H3Event,rule:Pick<MarketingAlertRule,'reportId'|'reportVersion'>){return (await readMarketingSavedRaw(event)).reports.find(row=>row.id===rule.reportId&&row.type==='marketing'&&row.version===rule.reportVersion)}
export async function getMarketingAlerts(event:H3Event){
 const scope=await marketingScope(event),state=await readMarketingAlertsRaw(event),unavailable=new Set<number>()
 for(const uid of new Set(state.rules.map(r=>r.ownerUid))){const actor=marketingAlertOwnerEvent(uid);try{await owner(actor.event,uid)}catch{unavailable.add(uid)}finally{actor.close()}}
 // Read-only status decoration does not impersonate or evaluate a revoked owner's report.
 const at=new Date().toISOString();state.rules=state.rules.map(r=>unavailable.has(r.ownerUid)?{...r,observation:{at,status:'owner_unavailable' as const,value:null}}:r)
 for(const job of state.deliveries)if(job.status==='sending'&&Date.now()-Date.parse(job.updatedAt)>60000){job.status='unknown';job.error='webhook_delivery_unknown';const notice=state.notices.find(n=>n.id===job.noticeId);if(notice)notice.delivery='unknown'}
 await assertMarketingScope(event,scope);return {state,provider:webhookStatus(),scheduleEnabled:process.env.NUXT_MARKETING_ALERT_WORKER==='true'}
}
export async function mutateMarketingAlerts(event:H3Event,body:Record<string,unknown>){
 await owner(event)
 if(Object.keys(body).some(k=>!['expectedVersion','action','id','expectedRuleVersion','spec'].includes(k))||!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<0||!Number.isSafeInteger(body.expectedRuleVersion)||Number(body.expectedRuleVersion)<0||(typeof body.action!=='string'||!['save','remove'].includes(body.action))||!(body.id===null||alertId(body.id)))throw fail(400,'marketing_invalid_alert')
 let spec:ReturnType<typeof parseMarketingAlertSpec>|undefined
 if(body.action==='save'){try{spec=parseMarketingAlertSpec(body.spec)}catch{throw fail(400,'marketing_invalid_alert')}}
 await change(event,async state=>{
  if(state.version!==body.expectedVersion)throw fail(409,'marketing_alert_conflict')
  const old=state.rules.find(r=>r.id===body.id)
  if(body.id&&!old)throw fail(404,'marketing_alert_missing')
  if((old?.version??0)!==body.expectedRuleVersion)throw fail(409,'marketing_alert_rule_conflict')
  if(body.action==='remove'){if(!old)throw fail(400,'marketing_invalid_alert');state.rules=state.rules.filter(r=>r.id!==old.id);return}
  const report=await saved(event,spec!)
  if(!report)throw fail(409,'marketing_alert_report_changed')
  if(spec!.operator==='drop_percent'&&report.spec.filters.compare==='none')throw fail(400,'marketing_alert_comparison_required')
  if(!old&&state.rules.length>=20)throw fail(409,'marketing_alert_limit')
  const principal=await owner(event),at=new Date().toISOString(),rule:MarketingAlertRule={...spec!,id:old?.id??randomUUID(),version:(old?.version??0)+1,ownerUid:principal.uid,createdAt:old?.createdAt??at,updatedAt:at,armed:true,lastNotifiedAt:old?.lastNotifiedAt??null,observation:null}
  state.rules=old?state.rules.map(r=>r.id===old.id?rule:r):[...state.rules,rule]
 })
 return getMarketingAlerts(event)
}
function enqueue(state:MarketingAlertState,rule:MarketingAlertRule,reportName:string,value:number,at:string){
 // Do not drop a pending/ambiguous delivery to make room; retired jobs may be pruned safely.
 state.deliveries=state.deliveries.filter(d=>d.status==='pending'||d.status==='sending'||state.notices.some(n=>n.id===d.noticeId)).slice(-100)
 const notice:MarketingAlertNotice={id:randomUUID(),ruleId:rule.id,ruleVersion:rule.version,ownerUid:rule.ownerUid,reportId:rule.reportId,reportVersion:rule.reportVersion,reportName,metric:rule.metric,operator:rule.operator,threshold:rule.threshold,value,createdAt:at,delivery:'disabled'}
 if(rule.webhook&&webhookStatus().configured){
  if(state.deliveries.length>=100){const retired=state.deliveries.findIndex(d=>d.status!=='pending'&&d.status!=='sending');if(retired>=0)state.deliveries.splice(retired,1)}
  if(state.deliveries.length>=100)notice.delivery='queue_full'
  else {notice.delivery='pending';state.deliveries.push({id:randomUUID(),noticeId:notice.id,ruleId:rule.id,ruleVersion:rule.version,ownerUid:rule.ownerUid,reportId:rule.reportId,reportVersion:rule.reportVersion,status:'pending',updatedAt:at,error:null})}
 }
 state.notices=[...state.notices,notice].slice(-100)
}
export async function checkMarketingAlerts(event:H3Event,options:{signal?:AbortSignal;worker?:boolean}={}){
 const scope=options.worker?null:await marketingScope(event),{guard}=location(event)
 if(running.has(guard))return {busy:true,checked:0,delivered:0}
 running.add(guard);const controller=new AbortController(),abort=()=>controller.abort(),response=event.node.res,disconnect=()=>{if(!response.writableEnded)abort()};response.once('close',disconnect);options.signal?.addEventListener('abort',abort,{once:true});if(options.signal?.aborted)abort();const timer=setTimeout(abort,45000);let checked=0,delivered=0
 try{
  const snapshot=await readMarketingAlertsRaw(event)
  for(const candidate of snapshot.rules){
   if(controller.signal.aborted||checked>=2)break
   if(!marketingAlertDue(candidate,Date.now()))continue
   const actor=marketingAlertOwnerEvent(candidate.ownerUid)
   try{
    await owner(actor.event,candidate.ownerUid)
    const rule=(await readMarketingAlertsRaw(actor.event)).rules.find(r=>r.id===candidate.id&&r.version===candidate.version)
    if(!rule||!marketingAlertDue(rule,Date.now()))continue
    let report=await saved(actor.event,rule),sample:number|null=null,stale=!report
    if(report){
     const local=new AbortController(),cancel=()=>local.abort();controller.signal.addEventListener('abort',cancel,{once:true});if(controller.signal.aborted)cancel();const deadline=setTimeout(cancel,20000);let release:(()=>void)|undefined
     try{release=await holdBiWork(actor.event);const result=await runMarketingReport(actor.event,resolveSavedMarketingFilters(report.spec),local.signal);if(!local.signal.aborted)sample=marketingAlertSample(result.report,rule)}catch{sample=null}
     finally{clearTimeout(deadline);controller.signal.removeEventListener('abort',cancel);release?.()}
     await owner(actor.event,rule.ownerUid);report=await saved(actor.event,rule);stale=!report
    }
    if(controller.signal.aborted)break
    await change(actor.event,async state=>{
     const live=state.rules.find(r=>r.id===rule.id&&r.version===rule.version&&r.enabled&&r.ownerUid===rule.ownerUid);if(!live)return
     // Disk-only revalidation while the shared definition queue is held prevents stale-spec commits.
     const current=await saved(actor.event,live),at=new Date().toISOString(),observation=observeMarketingAlert(live,sample,at,stale||!current?'report_changed':undefined)
     state.rules=state.rules.map(r=>r.id===live.id?observation.rule:r)
     if(observation.notify&&current)enqueue(state,live,current.name,sample!,at)
    });checked++
   }catch(error){if((error as {statusCode?:number}).statusCode!==403&&(error as {statusCode?:number}).statusCode!==401)throw error}
   finally{actor.close()}
  }
  if(!controller.signal.aborted)delivered=await deliverMarketingAlerts(event,controller.signal,options.worker===true)
  if(scope){await recordBiRead(event,'marketing.alerts.check');await assertMarketingScope(event,scope)}
  return {busy:false,checked,delivered,cancelled:controller.signal.aborted}
 }finally{clearTimeout(timer);response.off('close',disconnect);options.signal?.removeEventListener('abort',abort);controller.abort();running.delete(guard)}
}
async function deliverMarketingAlerts(discovery:H3Event,signal:AbortSignal,worker:boolean){
 if(!webhookStatus().configured)return 0
 // Provider enablement uses the existing fixed destination; no arbitrary form URL or secret is accepted.
 // Manual checks may deliver explicitly queued webhook notices; automatic checks require the marketing worker opt-in.
 if(worker&&process.env.NUXT_MARKETING_ALERT_WORKER!=='true')return 0
 const snapshot=await readMarketingAlertsRaw(discovery)
 return processMarketingAlertDeliveryBatch(snapshot.deliveries.filter(d=>d.status==='pending'||d.status==='sending'),async candidate=>{
  const actor=marketingAlertOwnerEvent(candidate.ownerUid);let claimed=false
  try{
   await owner(actor.event,candidate.ownerUid)
   const claim=await change(actor.event,async state=>{
    const job=state.deliveries.find(d=>d.id===candidate.id);if(!job||!['pending','sending'].includes(job.status))return null
    const notice=state.notices.find(n=>n.id===job.noticeId)
    if(job.status==='sending'){job.status='unknown';job.updatedAt=new Date().toISOString();job.error='webhook_worker_interrupted';if(notice)notice.delivery='unknown';return null}
    const rule=state.rules.find(r=>r.id===job.ruleId&&r.version===job.ruleVersion&&r.ownerUid===job.ownerUid&&r.enabled&&r.webhook)
    if(!notice||!rule||!await saved(actor.event,rule)){job.status='failed';job.error='webhook_rule_changed';job.updatedAt=new Date().toISOString();if(notice)notice.delivery='failed';return null}
    job.status='sending';job.updatedAt=new Date().toISOString();notice.delivery='sending'
    return {job:{...job},notice:{...notice}}
   })
   if(!claim)return false
   claimed=true
   let result:{status:'accepted'|'failed'|'unknown'|'retry';error?:string}
   try{result=await sendAlertWebhook(claim.job.id,{id:claim.job.id,type:'marketing_alert',project:String(useRuntimeConfig(actor.event).projectId),createdAt:claim.notice.createdAt,ruleId:claim.notice.ruleId,ruleVersion:claim.notice.ruleVersion,reportId:claim.notice.reportId,reportVersion:claim.notice.reportVersion,metric:claim.notice.metric,value:claim.notice.value,operator:claim.notice.operator,threshold:claim.notice.threshold},async()=>{
    if(signal.aborted)return false;await owner(actor.event,claim.job.ownerUid);const state=await readMarketingAlertsRaw(actor.event),rule=state.rules.find(r=>r.id===claim.job.ruleId&&r.version===claim.job.ruleVersion&&r.ownerUid===claim.job.ownerUid&&r.enabled&&r.webhook);return !!rule&&!!await saved(actor.event,rule)
   })}catch{result={status:'unknown',error:'webhook_delivery_unknown'}}
   // Persist final outcome with current owner authorization. If it fails, durable sending becomes unknown, never retried.
   await change(actor.event,state=>{const job=state.deliveries.find(d=>d.id===claim.job.id);if(job?.status==='sending'){job.status=result.status==='retry'?'failed':result.status;job.error=result.error??null;job.updatedAt=new Date().toISOString();const notice=state.notices.find(n=>n.id===job.noticeId);if(notice)notice.delivery=job.status}})
   return true
  }catch(error){if((error as {statusCode?:number}).statusCode!==403&&(error as {statusCode?:number}).statusCode!==401)throw error;return claimed}
  finally{actor.close()}
 },signal)
}
