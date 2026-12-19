import {parseExploreQuery,type ExploreTable} from '../reports/exploration.ts'
import type {SavedExploration} from '../../server/utils/reportDefinitions.ts'
export interface AlertSpec {name:string;reportId:string;reportVersion:number;operator:'above'|'below';threshold:number;intervalMinutes:5|15|60;enabled:boolean;webhook?:boolean}
export interface AlertObservation {at:string;status:'ok'|'breach'|'unavailable'|'report_changed';value:number|null}
export interface AlertRule extends AlertSpec {id:string;version:number;createdAt:string;updatedAt:string;armed:boolean;observation:AlertObservation|null}
export interface AlertNotice {id:string;ruleId:string;ruleVersion:number;reportId:string;reportVersion:number;reportName:string;measure:string;value:number;operator:'above'|'below';threshold:number;createdAt:string;readAt:string|null;webhookStatus?:string}
export interface AlertDelivery{id:string;noticeId:string;status:'pending'|'sending'|'accepted'|'unknown'|'failed';attempts:number;nextAt:string;leaseUntil?:string;error?:string}
export interface AlertState {rules:AlertRule[];inbox:AlertNotice[];deliveries?:AlertDelivery[];provider?:{configured:boolean;worker:boolean}}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
export const alertTime=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))
const name=(v:unknown):v is string=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=60&&!/[<>\x00-\x1f\x7f]/.test(v)
export function parseAlertSpec(raw:unknown):AlertSpec|null{
 if(!object(raw)||!name(raw.name)||typeof raw.reportId!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(raw.reportId)||!Number.isSafeInteger(raw.reportVersion)||Number(raw.reportVersion)<1||typeof raw.operator!=='string'||!['above','below'].includes(raw.operator)||typeof raw.threshold!=='number'||!Number.isFinite(raw.threshold)||raw.threshold<0||raw.threshold>1e12||typeof raw.intervalMinutes!=='number'||![5,15,60].includes(raw.intervalMinutes)||typeof raw.enabled!=='boolean'||raw.webhook!==undefined&&typeof raw.webhook!=='boolean')return null
 return {name:raw.name,reportId:raw.reportId,reportVersion:Number(raw.reportVersion),operator:raw.operator as AlertSpec['operator'],threshold:raw.threshold,intervalMinutes:raw.intervalMinutes as AlertSpec['intervalMinutes'],enabled:raw.enabled,...(raw.webhook===undefined?{}:{webhook:raw.webhook as boolean})}
}
export function eligibleAlertReport(raw:unknown):raw is SavedExploration{
 if(!object(raw)||raw.type!=='explore'||!Number.isSafeInteger(raw.version)||Number(raw.version)<1)return false
 const query=parseExploreQuery(raw.query)
 return !!query&&query.dimensions.length===0&&query.measures.length===1&&query.filters.every(filter=>!query.measures.includes(filter.field))
}
export function alertSample(report:SavedExploration,table:ExploreTable):number|undefined{
 if(!eligibleAlertReport(report)||!table||table.truncated!==false||!Array.isArray(table.rows)||table.rows.length!==1||!table.columns?.some(column=>column.id===report.query.measures[0]&&column.type==='number'))return
 const value=table.rows[0]![report.query.measures[0]!]
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=1e12?value:undefined
}
export function alertDue(rule:AlertRule,now:number):boolean{
 const last=rule.observation?Date.parse(rule.observation.at):NaN
 return rule.enabled&&(!Number.isFinite(last)||now<last||now-last>=rule.intervalMinutes*60000)
}
export function observeAlert(rule:AlertRule,value:number|undefined,at:string):{rule:AlertRule;notify:boolean}{
 if(value===undefined)return {rule:{...rule,observation:{at,status:'unavailable',value:rule.observation?.value??null}},notify:false}
 const breach=rule.operator==='above'?value>rule.threshold:value<rule.threshold
 return {rule:{...rule,armed:!breach,observation:{at,status:breach?'breach':'ok',value}},notify:breach&&rule.armed}
}
