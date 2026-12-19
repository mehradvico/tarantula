import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
import type {H3Event} from 'h3'
import {alertDue,alertSample,alertTime,eligibleAlertReport,observeAlert,parseAlertSpec,type AlertSpec,type AlertRule,type AlertState,type AlertNotice} from '../../shared/growth/alerts.ts'
import {readBiDefinitions,updateBiOwnerDefinitions} from './biDefinitions.ts'
import {webhookStatus} from './alertWebhook.ts'
import {listExplorations} from './reportDefinitions.ts'
import {fetchBiReport} from './biSource.ts'
const running=new Set<string>()
const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1e12
const id=(value:unknown)=>typeof value==='string'&&/^[-a-zA-Z0-9]{1,80}$/.test(value)
function location(event:H3Event){const config=useRuntimeConfig(event),file=resolve(String(config.alertsFile)),project=String(config.projectId);return {file,project,key:file+'\0'+project}}
function validate(rows:AlertState[]):AlertState{
 if(!rows.length)return {rules:[],inbox:[]}
 const state=rows[0]
 if(rows.length!==1||!state||!Array.isArray(state.rules)||state.rules.length>20||new Set(state.rules.map(row=>row?.id)).size!==state.rules.length||state.rules.some(row=>!parseAlertSpec(row)||!id(row.id)||!Number.isSafeInteger(row.version)||row.version<1||typeof row.armed!=='boolean'||!alertTime(row.createdAt)||!alertTime(row.updatedAt)||(row.observation!==null&&(!row.observation||!alertTime(row.observation.at)||!['ok','breach','unavailable','report_changed'].includes(row.observation.status)||(row.observation.value!==null&&!number(row.observation.value)))))||!Array.isArray(state.inbox)||state.inbox.length>200||new Set(state.inbox.map(row=>row?.id)).size!==state.inbox.length||state.inbox.some(row=>!id(row?.id)||!id(row.ruleId)||!Number.isSafeInteger(row.ruleVersion)||row.ruleVersion<1||!id(row.reportId)||!Number.isSafeInteger(row.reportVersion)||row.reportVersion<1||typeof row.reportName!=='string'||row.reportName.length>60||typeof row.measure!=='string'||!/^[_a-z]{1,40}$/.test(row.measure)||!number(row.value)||!number(row.threshold)||!['above','below'].includes(row.operator)||!alertTime(row.createdAt)||(row.readAt!==null&&!alertTime(row.readAt))))throw createError({statusCode:503,statusMessage:'alerts_store_invalid'})
 if(state.deliveries!==undefined&&(!Array.isArray(state.deliveries)||state.deliveries.length>100||new Set(state.deliveries.map(row=>row?.id)).size!==state.deliveries.length||state.deliveries.some(row=>!row||!id(row.id)||!id(row.noticeId)||!['pending','sending','accepted','unknown','failed'].includes(row.status)||!Number.isInteger(row.attempts)||row.attempts<0||row.attempts>3||!alertTime(row.nextAt)||row.leaseUntil!==undefined&&!alertTime(row.leaseUntil)||row.error!==undefined&&(typeof row.error!=='string'||row.error.length>80))))throw createError({statusCode:503,statusMessage:'alerts_store_invalid'})
 return state
}
function retain(state:AlertState,now=Date.now()):AlertState{return {...state,inbox:state.inbox.filter(row=>Date.parse(row.createdAt)>=now-30*86400000).slice(-200)}}
export async function getMetricAlerts(event:H3Event):Promise<AlertState>{const {file,project}=location(event);try{return retain(validate(await readBiDefinitions<AlertState>(event,file,project)))}catch{throw createError({statusCode:503,statusMessage:'alerts_store_invalid'})}}
function change<T>(event:H3Event,action:(state:AlertState)=>{state:AlertState;result:T}|Promise<{state:AlertState;result:T}>){
 const {file,project}=location(event)
 return updateBiOwnerDefinitions<AlertState,T>(event,file,project,async rows=>{const next=await action(retain(validate(rows)));validate([next.state]);return {rows:[next.state],result:next.result}})
}
export async function saveMetricAlert(event:H3Event,ruleId:string|null,raw:AlertSpec,expectedVersion:number):Promise<AlertRule>{
 const spec=parseAlertSpec(raw)
 if(!spec||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||(ruleId!==null&&!id(ruleId)))throw createError({statusCode:400,statusMessage:'invalid_alert'})
 const report=(await listExplorations(event)).find(row=>row.id===spec.reportId)
 if(!report||!eligibleAlertReport(report)||report.version!==spec.reportVersion)throw createError({statusCode:409,statusMessage:'alert_report_changed'})
 return change(event,state=>{
  const old=state.rules.find(row=>row.id===ruleId)
  if(ruleId&&!old)throw createError({statusCode:404,statusMessage:'alert_not_found'})
  if((old?.version??0)!==expectedVersion)throw createError({statusCode:409,statusMessage:'alert_version_conflict'})
  if(!old&&state.rules.length>=20)throw createError({statusCode:409,statusMessage:'alert_limit'})
  const at=new Date().toISOString(),rule:AlertRule={...spec,id:old?.id??randomUUID(),version:(old?.version??0)+1,createdAt:old?.createdAt??at,updatedAt:at,armed:true,observation:null}
  return {state:{...state,rules:old?state.rules.map(row=>row.id===rule.id?rule:row):[...state.rules,rule]},result:rule}
 })
}
export function deleteMetricAlert(event:H3Event,ruleId:string,expectedVersion:number){return change(event,state=>{
 const rule=state.rules.find(row=>row.id===ruleId);if(!rule)throw createError({statusCode:404,statusMessage:'alert_not_found'})
 if(!Number.isSafeInteger(expectedVersion)||rule.version!==expectedVersion)throw createError({statusCode:409,statusMessage:'alert_version_conflict'})
 return {state:{...state,rules:state.rules.filter(row=>row.id!==ruleId)},result:{ok:true}}
})}
export function readMetricAlert(event:H3Event,noticeId:string){return change(event,state=>{
 if(!state.inbox.some(row=>row.id===noticeId))throw createError({statusCode:404,statusMessage:'alert_notice_not_found'})
 return {state:{...state,inbox:state.inbox.map(row=>row.id===noticeId?{...row,readAt:row.readAt??new Date().toISOString()}:row)},result:{ok:true}}
})}
export interface AlertCheckOptions {source?:typeof fetchBiReport;now?:()=>number;budgetMs?:number;signal?:AbortSignal;reports?:typeof listExplorations}
export async function checkMetricAlerts(event:H3Event,options:AlertCheckOptions={}){
 const {key}=location(event);if(running.has(key))return {busy:true,checked:0}
 running.add(key);const overall=new AbortController(),external=()=>overall.abort(),response=event.node?.res
 const disconnected=()=>{if(!response?.writableEnded)overall.abort()};response?.once('close',disconnected);if(response?.destroyed)overall.abort()
 options.signal?.addEventListener('abort',external,{once:true});if(options.signal?.aborted)overall.abort()
 const now=options.now??Date.now,source=options.source??fetchBiReport,readReports=options.reports??listExplorations;let checked=0
 try{
  const snapshot=await getMetricAlerts(event)
  for(const original of snapshot.rules){
   if(overall.signal.aborted)break
   const rule=(await getMetricAlerts(event)).rules.find(row=>row.id===original.id&&row.version===original.version)
   if(!rule||!alertDue(rule,now()))continue
   const report=(await readReports(event)).find(row=>row.id===rule.reportId),valid=!!report&&eligibleAlertReport(report)&&report.version===rule.reportVersion
   let value:number|undefined,stale=!valid
   if(valid){
    const controller=new AbortController(),abort=()=>controller.abort();overall.signal.addEventListener('abort',abort,{once:true})
    const timer=setTimeout(abort,Math.min(Math.max(options.budgetMs??20000,1),20000))
    try{value=alertSample(report,await source(event,report.query,controller.signal));if(controller.signal.aborted)value=undefined}catch{value=undefined}
    finally{clearTimeout(timer);overall.signal.removeEventListener('abort',abort)}
    const current=(await readReports(event)).find(row=>row.id===rule.reportId);stale=!current||current.version!==rule.reportVersion
   }
   if(overall.signal.aborted)break
   const at=new Date(now()).toISOString()
   await change(event,async state=>{
    const live=state.rules.find(row=>row.id===rule.id&&row.version===rule.version)
    if(!live)return {state,result:false}
    // The shared definition-write queue is held for this disk-only read. A queued report edit/deletion cannot race the commit.
    const committedReport=(await listExplorations(event)).find(row=>row.id===live.reportId)
    const changedAtCommit=stale||!committedReport||!eligibleAlertReport(committedReport)||committedReport.version!==live.reportVersion
    const observation=changedAtCommit?{rule:{...live,observation:{at,status:'report_changed' as const,value:live.observation?.value??null}},notify:false}:observeAlert(live,value,at)
    let inbox=state.inbox,deliveries=(state.deliveries??[]).filter(row=>['pending','sending'].includes(row.status)||state.inbox.some(notice=>notice.id===row.noticeId)).slice(-100)
    if(observation.notify&&report){const notice:AlertNotice={id:randomUUID(),ruleId:live.id,ruleVersion:live.version,reportId:live.reportId,reportVersion:live.reportVersion,reportName:report.name,measure:report.query.measures[0]!,value:value!,operator:live.operator,threshold:live.threshold,createdAt:at,readAt:null};if(live.webhook){if(!webhookStatus().configured)notice.webhookStatus='disabled';else{if(deliveries.length>=100){const retired=deliveries.findIndex(row=>!['pending','sending'].includes(row.status));if(retired>=0)deliveries.splice(retired,1)}if(deliveries.length>=100)notice.webhookStatus='queue_full';else{notice.webhookStatus='queued';deliveries.push({id:randomUUID(),noticeId:notice.id,status:'pending',attempts:0,nextAt:at})}}}inbox=[...inbox,notice]}
    const next=retain({rules:state.rules.map(row=>row.id===live.id?observation.rule:row),inbox,deliveries},now());return {state:next,result:true}
   });checked++
  }
  return {busy:false,checked}
 }finally{running.delete(key);response?.off('close',disconnected);options.signal?.removeEventListener('abort',external)}
}

export const changeMetricAlertState=change
