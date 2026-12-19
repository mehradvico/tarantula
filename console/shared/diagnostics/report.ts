import {DIAGNOSTIC_METRICS} from './metrics.ts'
export const METRIC_LABELS:Record<string,string>={navigation_duration:'مدت بارگذاری صفحه',ttfb:'اولین بایت (TTFB)',dom_content_loaded:'آماده‌شدن DOM',load:'اجرای رویداد load',fcp:'اولین محتوای نمایان (FCP)',lcp:'بزرگ‌ترین محتوای نمایان (LCP)',network_duration:'مدت درخواست شبکه',cls:'جابه‌جایی چیدمان (CLS)'}
export interface DiagnosticQuery {kind:'errors'|'performance';days:7|30;version:string|null}
export interface ErrorGroup {type:string;script:string;line:number;column:number;version:string;events:number;users:number;firstSeen:string;lastSeen:string}
export interface MetricGroup {metric:string;unit:'ms'|'score';version:string;samples:number;users:number;p50:number;p95:number;minimum:number;maximum:number}
export interface DiagnosticReport extends DiagnosticQuery {events:number;users:number;errors:ErrorGroup[];metrics:MetricGroup[];truncated:boolean;generatedAt:string}
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
const release=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/.test(value)&&!/\s/.test(value)
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0
const date=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))
const types=['Error','TypeError','ReferenceError','SyntaxError','RangeError','URIError','EvalError','AggregateError','UnhandledRejection']
export function parseDiagnosticQuery(raw:unknown):DiagnosticQuery|null{
 if(!object(raw))return null
 const kind=raw.kind??'errors',days=raw.days??7,version=raw.version??null
 if(typeof kind!=='string'||!['errors','performance'].includes(kind)||![7,30,'7','30'].includes(days as number|string)||(version!==null&&!release(version)))return null
 return {kind:kind as DiagnosticQuery['kind'],days:Number(days) as 7|30,version:version as string|null}
}
export function parseDiagnosticReport(query:DiagnosticQuery,raw:unknown):DiagnosticReport|null{
 if(!parseDiagnosticQuery(query)||!object(raw)||raw.kind!==query.kind||raw.days!==query.days||raw.version!==query.version||!count(raw.events)||!count(raw.users)||raw.users>raw.events||typeof raw.truncated!=='boolean'||!date(raw.generatedAt)||!Array.isArray(raw.errors)||raw.errors.length>100||!Array.isArray(raw.metrics)||raw.metrics.length>1000||(query.kind==='errors'?raw.metrics.length:raw.errors.length))return null
 const events=raw.events,users=raw.users,at=Date.parse(raw.generatedAt),errors:ErrorGroup[]=[],metrics:MetricGroup[]=[];let total=0
 for(const row of raw.errors){
  if(!object(row)||typeof row.type!=='string'||!types.includes(row.type)||typeof row.script!=='string'||(row.script!=='unknown'&&(!/^\/[A-Za-z0-9_./-]{1,180}[.](?:js|mjs|wasm)$/.test(row.script)||row.script.includes('..')||row.script.startsWith('//')||/\s/.test(row.script)))||!count(row.line)||row.line>1e7||!count(row.column)||row.column>1e7||!release(row.version)||(query.version!==null&&row.version!==query.version)||!count(row.events)||row.events===0||!count(row.users)||row.users>row.events||row.users>users||row.events>events||!date(row.firstSeen)||!date(row.lastSeen)||Date.parse(row.firstSeen)>Date.parse(row.lastSeen)||Date.parse(row.firstSeen)<at-query.days*86400000-1||Date.parse(row.lastSeen)>at)return null
  errors.push({type:row.type,script:row.script,line:row.line,column:row.column,version:row.version,events:row.events,users:row.users,firstSeen:row.firstSeen,lastSeen:row.lastSeen});total+=row.events
 }
 for(const row of raw.metrics){
  if(!object(row)||typeof row.metric!=='string'||!Object.prototype.hasOwnProperty.call(DIAGNOSTIC_METRICS,row.metric)||row.unit!==DIAGNOSTIC_METRICS[row.metric as keyof typeof DIAGNOSTIC_METRICS]||!release(row.version)||(query.version!==null&&row.version!==query.version)||!count(row.samples)||row.samples===0||row.samples>events||!count(row.users)||row.users>row.samples||row.users>users)return null
  const maximum=row.unit==='score'?100:3600000
  if([row.minimum,row.maximum,row.p50,row.p95].some(value=>typeof value!=='number'||!Number.isFinite(value)||value<0||value>maximum)||Number(row.minimum)>Number(row.p50)||Number(row.p50)>Number(row.p95)||Number(row.p95)>Number(row.maximum))return null
  metrics.push({metric:row.metric,unit:row.unit as MetricGroup['unit'],version:row.version,samples:row.samples,users:row.users,p50:Number(row.p50),p95:Number(row.p95),minimum:Number(row.minimum),maximum:Number(row.maximum)});total+=row.samples
 }
 if(!Number.isSafeInteger(total)||total>events||(!raw.truncated&&total!==events))return null
 return {...query,events,users,errors,metrics,truncated:raw.truncated,generatedAt:raw.generatedAt}
}
