import type { AdSpendRow, BusinessAnnotation, DataIssue, MarketingBudget, MarketingFacts, MarketingFilters, MarketingWorkspace, SpendImportResult } from './contracts.ts'
const DAY = 86400000
function object(v: unknown): Record<string, unknown> { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Expected object'); return v as Record<string, unknown> }
function only(v: Record<string, unknown>, keys: string[]) { if (Object.keys(v).some(k => !keys.includes(k))) throw new Error('Unknown field') }
export function safeMarketingString(v: unknown, max = 160, empty = false): string {
  if (typeof v !== 'string' || v.length > max || (!empty && !v.trim()) || /[<>\x00-\x1f\x7f]/.test(v) || /(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?98|0)9\d{9}|https?:\/\/)/i.test(v)) throw new Error('Invalid or personal text')
  return v.trim()
}
export function marketingDate(v: unknown): string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0,10) !== v) throw new Error('Invalid date')
  return v
}
function number(v: unknown): number { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > Number.MAX_SAFE_INTEGER) throw new Error('Invalid nonnegative number'); return v }
function enumeration<T extends string>(v: unknown, values: readonly T[], fallback?: T): T { if (v === undefined && fallback) return fallback; if (!values.includes(v as T)) throw new Error('Invalid selection'); return v as T }
function id(v: unknown) { const x = safeMarketingString(v,80); if (!/^[\w-]+$/.test(x)) throw new Error('Invalid ID'); return x }
export function parseMarketingFilters(raw: unknown): MarketingFilters {
  const x = object(raw); only(x,['from','to','source','campaign','device','city','vendorKind','vendorId','groupBy','compare','attribution'])
  const from = marketingDate(x.from), to = marketingDate(x.to)
  if (to < from || (Date.parse(to)-Date.parse(from))/DAY >= 366) throw new Error('Date range must contain 1 to 366 days')
  const result: MarketingFilters = { from,to,groupBy:enumeration(x.groupBy,['day','week','month'],'day'),compare:enumeration(x.compare,['none','previous_period','previous_year'],'none'),attribution:enumeration(x.attribution,['first_touch','last_non_direct'],'last_non_direct') }
  for (const key of ['source','campaign','device','city','vendorKind','vendorId'] as const) if (x[key] !== undefined && x[key] !== '') result[key] = safeMarketingString(x[key])
  return result
}
export function parseBudget(raw: unknown): MarketingBudget {
  const x=object(raw); only(x,['id','month','source','campaign','budget','salesTarget','bookingTarget'])
  if (typeof x.month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(x.month)) throw new Error('Invalid month')
  const salesTarget=number(x.salesTarget), bookingTarget=number(x.bookingTarget)
  if (!Number.isInteger(salesTarget)||!Number.isInteger(bookingTarget)) throw new Error('Targets must be integers')
  return {id:id(x.id),month:x.month,source:safeMarketingString(x.source),campaign:safeMarketingString(x.campaign,160,true),budget:number(x.budget),salesTarget,bookingTarget}
}
export function parseAnnotation(raw: unknown): BusinessAnnotation { const x=object(raw); only(x,['id','at','title','kind']); return {id:id(x.id),at:marketingDate(x.at),title:safeMarketingString(x.title,240),kind:enumeration(x.kind,['campaign_start','campaign_stop','price','release','tracking','outage'])} }
export function parseIssue(raw: unknown): DataIssue {
  const x=object(raw); only(x,['id','reason','status','note','updatedAt']); if (typeof x.updatedAt!=='string'||!/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(x.updatedAt)||!Number.isFinite(Date.parse(x.updatedAt))) throw new Error('Invalid timestamp')
  return {id:id(x.id),reason:safeMarketingString(x.reason,240),status:enumeration(x.status,['open','investigating','resolved']),note:safeMarketingString(x.note,1000,true),updatedAt:x.updatedAt}
}
const spendKeys=['date','platform','account','campaignId','adGroupId','adId','source','medium','campaign','impressions','clicks','cost','currency']
function spendRow(raw: unknown): AdSpendRow {
  const x=object(raw); only(x,spendKeys); if (Object.keys(x).length!==spendKeys.length) throw new Error('Missing spend field')
  const currency=enumeration(x.currency,['IRT','IRR']), impressions=number(x.impressions), clicks=number(x.clicks)
  if (!Number.isInteger(impressions)||!Number.isInteger(clicks)||clicks>impressions) throw new Error('Invalid impressions/clicks')
  const result: AdSpendRow={date:marketingDate(x.date),platform:safeMarketingString(x.platform),account:safeMarketingString(x.account),campaignId:safeMarketingString(x.campaignId),adGroupId:safeMarketingString(x.adGroupId,160,true),adId:safeMarketingString(x.adId,160,true),source:safeMarketingString(x.source),medium:safeMarketingString(x.medium),campaign:safeMarketingString(x.campaign),impressions,clicks,cost:number(x.cost)/(currency==='IRR'?10:1),currency:'IRT'}
  return result
}
export function adSpendKey(x: AdSpendRow): string { return JSON.stringify([x.date,x.platform,x.account,x.campaignId,x.adGroupId,x.adId]) }
export function mergeAdSpend(existing: AdSpendRow[], incoming: AdSpendRow[]): AdSpendRow[] {
  const map=new Map<string,AdSpendRow>()
  for (const value of [...existing,...incoming]) {
    const row=spendRow(value), key=adSpendKey(row), prior=map.get(key)
    if(prior && (prior.source!==row.source||prior.medium!==row.medium||prior.campaign!==row.campaign)) throw new Error('Natural key has conflicting UTM mapping')
    map.set(key,row)
  }
  if(map.size>5000) throw new Error('Spend row limit exceeded')
  return [...map.values()]
}
function csv(text: string): string[][] {
  const rows:string[][]=[];let row:string[]=[],field='',quoted=false,closed=false
  const endField=()=>{row.push(field);field='';closed=false}
  for(let i=0;i<text.length;i++){
    const c=text[i]!
    if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else{quoted=false;closed=true}}else field+=c;continue}
    if(c===','){endField();continue}
    if(c==='\n'||c==='\r'){endField();if(c==='\r'&&text[i+1]==='\n')i++;if(row.some(Boolean))rows.push(row);row=[];continue}
    if(closed)throw new Error('Unexpected text after CSV quote')
    if(c==='"'){if(field!=='')throw new Error('Invalid CSV quote');quoted=true}else field+=c
  }
  if(quoted)throw new Error('Unclosed CSV quote');endField();if(row.some(Boolean))rows.push(row);return rows
}
export function parseSpendImport(text: string, format: 'csv'|'json'): SpendImportResult {
  const errors:SpendImportResult['errors']=[]; const rows:AdSpendRow[]=[]
  try {
    if(typeof text!=='string'||text.length>4_000_000)throw new Error('Import size exceeded')
    let input:unknown
    if(format==='json')input=JSON.parse(text)
    else if(format==='csv'){const [headers,...records]=csv(text.replace(/^\uFEFF/,''));if(!headers||headers.length!==spendKeys.length||new Set(headers).size!==headers.length||headers.some(h=>!spendKeys.includes(h)))throw new Error('CSV headers must exactly match allowed spend fields');input=records.map(values=>{if(values.length!==headers.length)throw new Error('CSV column count mismatch');return Object.fromEntries(headers.map((h,i)=>[h,['cost','impressions','clicks'].includes(h)?(values[i]?.trim()===''?NaN:Number(values[i])):values[i]]))})}
    else throw new Error('Unsupported import format')
    if(!Array.isArray(input)||input.length>5000)throw new Error('Expected up to 5000 rows')
    const mappings=new Map<string,string>()
    input.forEach((value,index)=>{try {const row=spendRow(value),key=adSpendKey(row),mapping=JSON.stringify([row.source,row.medium,row.campaign]);if(mappings.has(key)&&mappings.get(key)!==mapping)throw new Error('Natural key has conflicting UTM mapping');mappings.set(key,mapping);rows.push(row)}catch(error){errors.push({row:index+1,field:'row',message:error instanceof Error?error.message:'Invalid row'})}})
    // Atomic import: a mapping error cannot leave a partially accepted cost file.
    return {rows:errors.length?[]:mergeAdSpend([],rows),errors}
  } catch(error) { return {rows:[],errors:[{row:0,field:'file',message:error instanceof Error?error.message:'Invalid import'}]} }
}
export function emptyMarketingWorkspace(): MarketingWorkspace {return {spend:[],budgets:[],annotations:[],issues:[]}}
export function validateMarketingWorkspace(raw: unknown): MarketingWorkspace {
  const x=object(raw);only(x,['spend','budgets','annotations','issues'])
  const read=<T>(key:string,limit:number,parser:(value:unknown)=>T):T[]=>{const values=x[key];if(!Array.isArray(values)||values.length>limit)throw new Error('Workspace quota exceeded');const parsed=values.map(parser);const ids=parsed.map(v=>(v as {id?:string}).id).filter(Boolean);if(new Set(ids).size!==ids.length)throw new Error('Duplicate ID');return parsed}
  return {spend:mergeAdSpend([],read('spend',5000,spendRow)),budgets:read('budgets',100,parseBudget),annotations:read('annotations',200,parseAnnotation),issues:read('issues',200,parseIssue)}
}
export function parseMarketingFacts(raw: unknown): MarketingFacts {
  const x=object(raw),from=marketingDate(x.from),to=marketingDate(x.to)
  const timestamp=(value:unknown):string=>{if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value)||!Number.isFinite(Date.parse(value)))throw new Error('Invalid timestamp');return value}
  if(to<from||x.timeZone!=='Asia/Tehran'||x.currency!=='IRT'||typeof x.truncated!=='boolean')throw new Error('Invalid facts metadata')
  const list=(key:string):Record<string,unknown>[]=>{const rows=x[key];if(!Array.isArray(rows)||rows.length>100000)throw new Error('Invalid facts collection');return rows.map(object)}
  const opaque=(value:unknown):string=>{
    if(typeof value!=='string'||!value)throw new Error('Invalid fact identifier')
    // The API emits SHA-256 HMAC pseudonyms. Their random hex digits may coincidentally
    // contain a phone-shaped substring; they are identifiers, not free-text contact data.
    if(/^[a-f0-9]{64}$/i.test(value))return value
    // Pastil order IDs encode Jalali yyyyMMdd + HHmmssff (ProductOrderService).
    // Numeric date/time identifiers can contain a phone-shaped substring.
    // Accept this bounded identifier format only; free text retains its PII checks.
    if(/^(?:purchase:)?1[34]\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[01]\d|2[0-3])[0-5]\d[0-5]\d\d{2}$/.test(value))return value
    return safeMarketingString(value,240)
  }
  const nullableString=(value:unknown):string|null=>value===null?null:safeMarketingString(value,500,true)
  const nullableOpaque=(value:unknown):string|null=>value===null?null:opaque(value)
  const nullableTime=(value:unknown):string|null=>value===null?null:timestamp(value)
  const nullableMoney=(value:unknown):number|null=>{if(value===null)return null;if(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)throw new Error('Invalid money');return value}
  const stringFields=['source','medium','campaign','content','term','device','city'] as const
  const common=(row:Record<string,unknown>)=>Object.fromEntries(stringFields.map(key=>[key,nullableString(row[key])])) as Pick<MarketingFacts['sessions'][number],typeof stringFields[number]>
  // Strip queries/fragments from landing pages: attribution never requires personal URL parameters.
  const landing=(value:unknown):string|null=>{if(value===null)return null;if(typeof value!=='string'||value.length>2000||/[<>\x00-\x1f\x7f]/.test(value))throw new Error('Invalid landing page');let path=value.split(/[?#]/)[0]!;if(/^https?:\/\//i.test(path)){try{const url=new URL(path);path=url.pathname}catch{throw new Error('Invalid landing page')}}return safeMarketingString(path,500,true)}
  const sources=list('sources').map(row=>{if(typeof row.available!=='boolean')throw new Error('Invalid source availability');return {id:opaque(row.id),available:row.available,lastUpdatedAt:nullableTime(row.lastUpdatedAt),error:row.error===null?null:safeMarketingString(row.error,500,true)}})
  const sessions=list('sessions').map(row=>({id:opaque(row.id),anonymousId:nullableOpaque(row.anonymousId),userKey:row.userKey===undefined?null:nullableOpaque(row.userKey),startedAt:timestamp(row.startedAt),...common(row),landingPage:landing(row.landingPage)}))
  const conversions=list('conversions').map(row=>({id:opaque(row.id),type:enumeration(row.type,['purchase','booking_paid']),paymentId:opaque(row.paymentId),orderId:row.orderId==null?null:opaque(row.orderId),bookingId:row.bookingId==null?null:opaque(row.bookingId),firstObservedPaidAt:row.firstObservedPaidAt==null?null:timestamp(row.firstObservedPaidAt),paidAt:timestamp(row.paidAt),userKey:nullableOpaque(row.userKey),sessionId:nullableOpaque(row.sessionId),anonymousId:nullableOpaque(row.anonymousId),...common(row),landingPage:landing(row.landingPage),vendorKind:nullableString(row.vendorKind),vendorId:nullableOpaque(row.vendorId),productId:nullableOpaque(row.productId),serviceId:nullableOpaque(row.serviceId),status:nullableString(row.status),completedAt:nullableTime(row.completedAt),cancelledAt:nullableTime(row.cancelledAt),firstPaidAt:nullableTime(row.firstPaidAt),gross:nullableMoney(row.gross),discount:nullableMoney(row.discount),refund:nullableMoney(row.refund),netRevenue:nullableMoney(row.netRevenue),directCost:nullableMoney(row.directCost),deliveryCost:nullableMoney(row.deliveryCost),paymentCost:nullableMoney(row.paymentCost),vendorShare:nullableMoney(row.vendorShare),contribution:nullableMoney(row.contribution)}))
  const events=list('events').map(row=>{
    const paymentId=row.paymentId==null?null:row.paymentId
    if(paymentId!==null&&(typeof paymentId!=='string'||!/^[1-9]\d{0,18}$/.test(paymentId)||paymentId.length===19&&paymentId>'9223372036854775807'))throw new Error('Invalid event payment ID')
    const revision=row.revision==null?null:row.revision
    if(revision!==null&&(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<1))throw new Error('Invalid experiment revision')
    return {id:opaque(row.id),sessionId:nullableOpaque(row.sessionId),occurredAt:timestamp(row.occurredAt),name:safeMarketingString(row.name,160),vendorId:nullableOpaque(row.vendorId),productId:nullableOpaque(row.productId),serviceId:nullableOpaque(row.serviceId),experiment:row.experiment==null?null:nullableString(row.experiment),variant:row.variant==null?null:nullableString(row.variant),revision:revision as number|null,paymentId:paymentId as string|null,page:row.page==null?null:landing(row.page),device:row.device==null?null:enumeration(row.device,['unknown','mobile','tablet','desktop'])}
  })
  return {from,to,timeZone:'Asia/Tehran',currency:'IRT',generatedAt:timestamp(x.generatedAt),sources,conversions,sessions,events,truncated:x.truncated}
}

