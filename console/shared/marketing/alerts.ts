import type {MarketingReport,MarketingSummary,MarketingSource} from './contracts.ts'
export const marketingAlertMetrics=['purchases','bookings','sessions','spend','netRevenue','roas','cac','budgetOverPace','sourceUnavailable','spendWithoutConversion'] as const
export type MarketingAlertMetric=typeof marketingAlertMetrics[number]
export interface MarketingAlertSpec{reportId:string;reportVersion:number;metric:MarketingAlertMetric;operator:'above'|'below'|'drop_percent';threshold:number;intervalMinutes:number;cooldownMinutes:number;enabled:boolean;webhook:boolean}
export interface MarketingAlertObservation{at:string;status:'ok'|'breach'|'unavailable'|'report_changed'|'owner_unavailable';value:number|null}
export interface MarketingAlertRule extends MarketingAlertSpec{id:string;version:number;ownerUid:number;createdAt:string;updatedAt:string;armed:boolean;lastNotifiedAt:string|null;observation:MarketingAlertObservation|null}
export interface MarketingAlertNotice{id:string;ruleId:string;ruleVersion:number;ownerUid:number;reportId:string;reportVersion:number;reportName:string;metric:MarketingAlertMetric;operator:MarketingAlertSpec['operator'];threshold:number;value:number;createdAt:string;delivery:'disabled'|'queue_full'|'pending'|'sending'|'accepted'|'failed'|'unknown'}
export interface MarketingAlertDelivery{id:string;noticeId:string;ruleId:string;ruleVersion:number;ownerUid:number;reportId:string;reportVersion:number;status:'pending'|'sending'|'accepted'|'failed'|'unknown';updatedAt:string;error:string|null}
export interface MarketingAlertState{version:number;rules:MarketingAlertRule[];notices:MarketingAlertNotice[];deliveries:MarketingAlertDelivery[]}
export const emptyMarketingAlertState=():MarketingAlertState=>({version:0,rules:[],notices:[],deliveries:[]})
export const alertId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v)
export const alertTime=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v)&&Number.isFinite(Date.parse(v))
const numeric=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1e12
const integer=(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):v is number=>Number.isSafeInteger(v)&&Number(v)>=min&&Number(v)<=max
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('marketing_invalid_alert');return v as Record<string,unknown>}
export function parseMarketingAlertSpec(raw:unknown):MarketingAlertSpec{
 const v=obj(raw);if(Object.keys(v).some(k=>!['reportId','reportVersion','metric','operator','threshold','intervalMinutes','cooldownMinutes','enabled','webhook'].includes(k))||!alertId(v.reportId)||!v.reportId.startsWith('marketing_')||!integer(v.reportVersion,1)||!marketingAlertMetrics.includes(v.metric as MarketingAlertMetric)||(typeof v.operator!=='string'||!['above','below','drop_percent'].includes(v.operator))||!numeric(v.threshold)||v.operator==='drop_percent'&&v.threshold<0||!integer(v.intervalMinutes,15,1440)||!integer(v.cooldownMinutes,15,10080)||typeof v.enabled!=='boolean'||typeof v.webhook!=='boolean')throw Error('marketing_invalid_alert')
 return v as unknown as MarketingAlertSpec
}
function specOf(row:Record<string,unknown>){return Object.fromEntries(['reportId','reportVersion','metric','operator','threshold','intervalMinutes','cooldownMinutes','enabled','webhook'].map(k=>[k,row[k]]))}
export function validateMarketingAlertState(raw:unknown):MarketingAlertState{
 const s=obj(raw);if(Object.keys(s).some(k=>!['version','rules','notices','deliveries'].includes(k))||!integer(s.version)||!Array.isArray(s.rules)||s.rules.length>20||!Array.isArray(s.notices)||s.notices.length>100||!Array.isArray(s.deliveries)||s.deliveries.length>100)throw Error('marketing_alert_store_invalid')
 const unique=(rows:unknown[])=>new Set(rows.map(r=>obj(r).id)).size===rows.length
 if(!unique(s.rules)||!unique(s.notices)||!unique(s.deliveries))throw Error('marketing_alert_store_invalid')
 for(const raw of s.rules){const row=obj(raw);parseMarketingAlertSpec(specOf(row));if(Object.keys(row).some(k=>!['reportId','reportVersion','metric','operator','threshold','intervalMinutes','cooldownMinutes','enabled','webhook','id','version','ownerUid','createdAt','updatedAt','armed','lastNotifiedAt','observation'].includes(k))||!alertId(row.id)||!integer(row.version,1)||!integer(row.ownerUid,0,2147483647)||!alertTime(row.createdAt)||!alertTime(row.updatedAt)||typeof row.armed!=='boolean'||row.lastNotifiedAt!==null&&!alertTime(row.lastNotifiedAt))throw Error('marketing_alert_store_invalid');if(row.observation!==null){const o=obj(row.observation);if(Object.keys(o).some(k=>!['at','status','value'].includes(k))||!alertTime(o.at)||!['ok','breach','unavailable','report_changed','owner_unavailable'].includes(String(o.status))||o.value!==null&&!numeric(o.value))throw Error('marketing_alert_store_invalid')}}
 for(const raw of s.notices){const n=obj(raw);if(Object.keys(n).some(k=>!['id','ruleId','ruleVersion','ownerUid','reportId','reportVersion','reportName','metric','operator','threshold','value','createdAt','delivery'].includes(k))||!alertId(n.id)||!alertId(n.ruleId)||!integer(n.ruleVersion,1)||!integer(n.ownerUid,0,2147483647)||!alertId(n.reportId)||!integer(n.reportVersion,1)||typeof n.reportName!=='string'||n.reportName.length>60||!marketingAlertMetrics.includes(n.metric as MarketingAlertMetric)||!['above','below','drop_percent'].includes(String(n.operator))||!numeric(n.threshold)||!numeric(n.value)||!alertTime(n.createdAt)||!['disabled','queue_full','pending','sending','accepted','failed','unknown'].includes(String(n.delivery)))throw Error('marketing_alert_store_invalid')}
 for(const raw of s.deliveries){const d=obj(raw);if(Object.keys(d).some(k=>!['id','noticeId','ruleId','ruleVersion','ownerUid','reportId','reportVersion','status','updatedAt','error'].includes(k))||!alertId(d.id)||!alertId(d.noticeId)||!alertId(d.ruleId)||!integer(d.ruleVersion,1)||!integer(d.ownerUid,0,2147483647)||!alertId(d.reportId)||!integer(d.reportVersion,1)||!['pending','sending','accepted','failed','unknown'].includes(String(d.status))||!alertTime(d.updatedAt)||d.error!==null&&(typeof d.error!=='string'||!/^[_a-z]{1,80}$/.test(d.error)))throw Error('marketing_alert_store_invalid')}
 return s as unknown as MarketingAlertState
}
function source(sources:MarketingSource[],id:'commerce'|'sessions'){
 if(id==='sessions')return sources.some(s=>s.id==='sessions'&&s.available)
 const commerce=sources.find(s=>s.id==='commerce');return commerce?commerce.available:['purchases','bookings'].every(id=>sources.some(s=>s.id===id&&s.available))
}
function financial(metric:MarketingAlertMetric){return ['purchases','bookings','netRevenue','roas','cac','spendWithoutConversion'].includes(metric)}
function value(summary:MarketingSummary,metric:MarketingAlertMetric,sources:MarketingSource[]):number|null{
 if(financial(metric)&&!source(sources,'commerce')||metric==='sessions'&&!source(sources,'sessions'))return null
 const n=summary[metric as keyof MarketingSummary];return numeric(n)?n:null
}
export function marketingAlertSample(report:MarketingReport,rule:Pick<MarketingAlertSpec,'metric'|'operator'>):number|null{
 if(report.quality.warnings.some(w=>w.startsWith('Facts are truncated;')))return null
 if(rule.metric==='sessions'&&(report.filters.city||report.filters.vendorId||report.filters.vendorKind))return null
 let current:number|null
 if(rule.metric==='sourceUnavailable')current=report.quality.sources.length?report.quality.sources.filter(s=>!s.available).length:null
 else if(rule.metric==='budgetOverPace'){const complete=report.budgets.filter(b=>numeric(b.actualSpend)&&numeric(b.spendRate));current=complete.length?complete.filter(b=>b.overPace).length:null}
 else if(rule.metric==='spendWithoutConversion'){
  if(!source(report.quality.sources,'commerce')||report.quality.warnings.some(w=>w.startsWith('Attribution is incomplete')||w.startsWith('The full 30-day attribution history')||w.startsWith('Some conversions have no campaign mapping')))current=null
  else current=numeric(report.overview.spend)&&numeric(report.overview.conversions)?(report.overview.conversions===0?report.overview.spend:0):null
 }else current=value(report.overview,rule.metric,report.quality.sources)
 if(rule.operator!=='drop_percent')return current
 if(!report.comparison||report.comparison.truncated||['sourceUnavailable','budgetOverPace','spendWithoutConversion'].includes(rule.metric))return null
 const previous=value(report.comparison.summary,rule.metric,report.comparison.sources)
 return current!==null&&previous!==null&&previous>0?(previous-current)/previous*100:null
}
export function marketingAlertDue(rule:MarketingAlertRule,now:number){return rule.enabled&&(!rule.observation||now-Date.parse(rule.observation.at)>=rule.intervalMinutes*60000)}
export function observeMarketingAlert(rule:MarketingAlertRule,value:number|null,at:string,status?:'report_changed'|'owner_unavailable'):{rule:MarketingAlertRule;notify:boolean}{
 if(status||value===null||!numeric(value))return {rule:{...rule,observation:{at,status:status??'unavailable',value:null}},notify:false}
 const breach=rule.operator==='below'?value<rule.threshold:value>rule.threshold
 const notify=breach&&rule.armed&&(!rule.lastNotifiedAt||Date.parse(at)-Date.parse(rule.lastNotifiedAt)>=rule.cooldownMinutes*60000)
 return {rule:{...rule,armed:breach?(notify?false:rule.armed):true,lastNotifiedAt:notify?at:rule.lastNotifiedAt,observation:{at,status:breach?'breach':'ok',value}},notify}
}

/** Scan the bounded queue without allowing revoked/stale jobs to starve later owners. True means a durable send claim was made. */
export async function processMarketingAlertDeliveryBatch<T extends {id:string}>(rows:readonly T[],claimAndSend:(row:T)=>Promise<boolean>,signal?:AbortSignal):Promise<number>{
 let attempted=0;const seen=new Set<string>()
 for(const row of rows.slice(0,100)){
  if(signal?.aborted||attempted>=2)break
  if(seen.has(row.id))continue;seen.add(row.id)
  if(await claimAndSend(row))attempted++
 }
 return attempted
}
