import type { AdSpendRow, CohortRow, FunnelStep, MarketingConversion, MarketingFacts, MarketingFilters, MarketingGroup, MarketingReport, MarketingReportOptions, MarketingSession, MarketingSummary, MetricChange } from './contracts.ts'
const DAY=86400000
const tehranFormatter=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'})
export function tehranDay(at:string):string {const parts=tehranFormatter.formatToParts(new Date(at));return ['year','month','day'].map(k=>parts.find(p=>p.type===k)?.value).join('-')}
export function shiftDay(day:string,days:number):string{return new Date(Date.parse(day)+days*DAY).toISOString().slice(0,10)}
export function comparisonRange(filters:MarketingFilters):{from:string;to:string}|null {
  const days=Math.round((Date.parse(filters.to)-Date.parse(filters.from))/DAY)+1
  if(filters.compare==='none')return null
  if(filters.compare==='previous_period')return {from:shiftDay(filters.from,-days),to:shiftDay(filters.from,-1)}
  const date=new Date(filters.from);const month=date.getUTCMonth();date.setUTCFullYear(date.getUTCFullYear()-1);if(date.getUTCMonth()!==month)date.setUTCDate(0)
  const from=date.toISOString().slice(0,10);return {from,to:shiftDay(from,days-1)}
}
export function metricChange(current:number|null,previous:number|null):MetricChange{return {absolute:current===null||previous===null?null:current-previous,percent:current===null||previous===null||previous===0?null:(current-previous)/Math.abs(previous)}}
export function conditionalChange(current:number|null,previous:number|null,lowerIsBetter=false):{change:MetricChange;tone:'positive'|'negative'|'neutral'|'unknown'}{const change=metricChange(current,previous);return {change,tone:change.absolute===null?'unknown':change.absolute===0?'neutral':(change.absolute>0)!==lowerIsBetter?'positive':'negative'}}
const ratio=(a:number|null,b:number|null):number|null=>a===null||b===null||b===0?null:a/b
export function completeSum<T>(rows:T[],value:(row:T)=>number|null):number|null {let sum=0;for(const row of rows){const n=value(row);if(n===null||!Number.isFinite(n))return null;sum+=n;if(!Number.isSafeInteger(Math.trunc(sum)))return null}return sum}
function unique<T>(rows:T[],key:(row:T)=>string):T[]{const seen=new Set<string>();return rows.filter(row=>{const k=key(row);if(seen.has(k))return false;seen.add(k);return true})}
const stageFailureNames:Record<string,string>={view_item:'view_item_failed',add_to_cart:'add_to_cart_failed',begin_checkout:'checkout_failed',view_vendor:'view_service_failed',booking_start:'booking_start_failed',booking_slot_selected:'booking_slot_failed',booking_payment_started:'booking_payment_failed'}
const failureNames=new Set(['checkout_failed','booking_failed','payment_failed','checkout_outcome_unknown','$error','view_item_failed','add_to_cart_failed','view_service_failed','booking_start_failed','booking_slot_failed','booking_payment_failed'])
const known=(source:string|null)=>!!source&&!['unknown','(unknown)'].includes(source.toLowerCase())
const direct=(source:string|null)=>!!source&&['direct','(direct)'].includes(source.toLowerCase())
const within=(day:string,f:Pick<MarketingFilters,'from'|'to'>)=>day>=f.from&&day<=f.to
function matchDimensions(row:{source?:string|null;campaign?:string|null;device?:string|null;city?:string|null;vendorKind?:string|null;vendorId?:string|null},f:MarketingFilters):boolean{return (['source','campaign','device','city','vendorKind','vendorId'] as const).every(k=>!f[k]||row[k]===f[k])}
function attributed(conversion:MarketingConversion,sessions:MarketingSession[],f:MarketingFilters):MarketingConversion {
  const paid=Date.parse(conversion.paidAt),lower=paid-30*DAY
  const touches=sessions.filter(s=>Date.parse(s.startedAt)<=paid&&Date.parse(s.startedAt)>=lower&&((conversion.sessionId!==null&&s.id===conversion.sessionId)||(conversion.anonymousId!==null&&s.anonymousId===conversion.anonymousId)||(conversion.userKey!==null&&s.userKey!=null&&s.userKey===conversion.userKey))).sort((a,b)=>Date.parse(a.startedAt)-Date.parse(b.startedAt))
  const session=f.attribution==='first_touch'?touches[0]:[...touches].reverse().find(s=>known(s.source)&&!direct(s.source))??touches.at(-1)
  // Conversion UTM is an explicit server touch; it never creates a session join.
  const result=session?{...conversion,source:session.source,medium:session.medium,campaign:session.campaign,content:session.content,term:session.term,landingPage:conversion.landingPage??session.landingPage,device:conversion.device??session.device}:conversion
  return {...result,unattributedReason:known(result.source)?null:session?'unknown_source':conversion.sessionId===null&&conversion.anonymousId===null&&conversion.userKey===null?'no_identity_link':'no_touch_in_window',campaignMappingReason:!known(result.source)?'source_unknown':direct(result.source)?'direct':known(result.campaign)?null:'campaign_missing'}
}
export function sourceAvailable(facts: Pick<MarketingFacts,'sources'>,kind:string):boolean {
  const aliases:Record<string,string[]>={sessions:['sessions','marketing_sessions'],events:['events','marketing_events'],purchases:['purchases','orders','marketing_orders','conversions','commerce'],bookings:['bookings','marketing_bookings','conversions','commerce']}
  return facts.sources.some(s=>aliases[kind]?.includes(s.id)&&s.available)
}
export function commerceRecordsTruncated(facts: MarketingFacts): boolean {
  // MarketingAnalyticsReader.MaxRows is applied independently to each API collection.
  // Keep the conservative result if no collection explains an asserted truncation flag.
  const cap = 10_000
  return facts.truncated && (facts.conversions.length >= cap
    || Math.max(facts.events.length, facts.sessions.length) < cap)
}
/** Rows must already be restricted to the summary's source/campaign scope; supplied zero-cost rows count as explicit coverage. */
export function hasDailySpendCoverage(rows:AdSpendRow[],period:Pick<MarketingFilters,'from'|'to'>):boolean {
 const start=Date.parse(period.from),end=Date.parse(period.to),days=(end-start)/DAY+1
 if(!Number.isInteger(days)||days<1||days>366)return false
 const supplied=new Set(rows.filter(row=>within(row.date,period)).map(row=>row.date))
 for(let offset=0;offset<days;offset++)if(!supplied.has(shiftDay(period.from,offset)))return false
 return true
}
function trendPeriod(key:string,groupBy:MarketingFilters['groupBy'],filters:MarketingFilters):Pick<MarketingFilters,'from'|'to'> {
 let from=groupBy==='month'?key+'-01':key,to=from
 if(groupBy==='week')to=shiftDay(from,6)
 else if(groupBy==='month'){const date=new Date(from+'T00:00:00Z');date.setUTCMonth(date.getUTCMonth()+1,0);to=date.toISOString().slice(0,10)}
 return {from:from<filters.from?filters.from:from,to:to>filters.to?filters.to:to}
}
function summarize(facts:MarketingFacts,conversions:MarketingConversion[],sessions:MarketingSession[],spend:AdSpendRow[],f:MarketingFilters,spendScope:boolean,attributionComplete:boolean,financeTruncated=facts.truncated):MarketingSummary {
  const purchases=conversions.filter(c=>c.type==='purchase'),bookings=conversions.filter(c=>c.type==='booking_paid')
  const commerceAvailable=sourceAvailable(facts,'purchases')&&sourceAvailable(facts,'bookings')
  const moneyAvailable=!financeTruncated&&commerceAvailable
  const money=(field:'netRevenue'|'contribution'|'refund')=>moneyAvailable?completeSum(conversions,c=>c[field]):null
  const cost=spendScope&&spend.length?completeSum(spend,s=>s.cost):null
  const impressions=spendScope&&spend.length?completeSum(spend,s=>s.impressions):null,clicks=spendScope&&spend.length?completeSum(spend,s=>s.clicks):null
  const coveredSpend=spendScope&&hasDailySpendCoverage(spend,f)
  const attributable=coveredSpend&&attributionComplete&&conversions.every(c=>known(c.source))&&!facts.truncated&&facts.from<=shiftDay(f.from,-30)
  const identityComplete=conversions.every(c=>c.userKey!==null&&c.firstPaidAt!==null)
  const newCustomers=!facts.truncated&&commerceAvailable&&identityComplete?new Set(conversions.filter(c=>c.firstPaidAt!==null&&c.paidAt===c.firstPaidAt&&within(tehranDay(c.firstPaidAt),f)).map(c=>c.userKey)).size:null
  const eligibleSessionIds=new Set(sessions.map(s=>s.id));const conversionRate=(rows:MarketingConversion[])=>!facts.truncated&&sourceAvailable(facts,'sessions')&&rows.every(c=>c.sessionId!==null&&eligibleSessionIds.has(c.sessionId))?ratio(new Set(rows.map(c=>c.sessionId)).size,sessions.length):null
  return {sessions:sessions.length,purchases:purchases.length,bookings:bookings.length,conversions:conversions.length,newCustomers,spend:cost,impressions,clicks,netRevenue:money('netRevenue'),contribution:money('contribution'),refunds:money('refund'),cac:attributable?ratio(cost,newCustomers):null,roas:attributable?ratio(money('netRevenue'),cost):null,aov:moneyAvailable?ratio(completeSum(purchases,c=>c.netRevenue),purchases.length):null,purchaseConversionRate:sourceAvailable(facts,'purchases')?conversionRate(purchases):null,bookingConversionRate:sourceAvailable(facts,'bookings')?conversionRate(bookings):null,ctr:ratio(clicks,impressions),cpc:ratio(cost,clicks)}
}
export function bucket(day:string,group:MarketingFilters['groupBy']):string {if(group==='month')return day.slice(0,7);if(group==='week'){const d=new Date(day);return shiftDay(day,-((d.getUTCDay()+1)%7))}return day}
function funnel(facts:MarketingFacts,sessions:MarketingSession[],conversions:MarketingConversion[],kind:'purchase'|'booking_paid',f:MarketingFilters):FunnelStep[]{
  const steps=kind==='purchase'?[['view_item','product_view'],['add_to_cart'],['begin_checkout','checkout_started'],['purchase']]:[['view_vendor','view_service','service_view','vendor_view'],['booking_start','booking_started','begin_booking'],['booking_slot_selected','select_slot','select_booking_time'],['booking_payment_started','begin_booking_payment'],['booking_paid']]
  const sessionIds=new Set(sessions.map(s=>s.id)),events=unique(facts.events,e=>e.id).filter(e=>e.sessionId!==null&&sessionIds.has(e.sessionId))
  const sessionsById=new Map(sessions.map(s=>[s.id,s])),eventsBySession=new Map<string,typeof events>(),conversionsBySession=new Map<string,MarketingConversion[]>();for(const event of events){const rows=eventsBySession.get(event.sessionId!)??[];rows.push(event);eventsBySession.set(event.sessionId!,rows)}for(const conversion of conversions)if(conversion.sessionId!==null){const rows=conversionsBySession.get(conversion.sessionId)??[];rows.push(conversion);conversionsBySession.set(conversion.sessionId,rows)};let candidates=new Map(sessions.map(s=>[s.id,Date.parse(s.startedAt)])),previous=sessions.length
  return steps.map((names,index)=>{const next=new Map<string,number>();for(const [sessionId,last] of candidates){const session=sessionsById.get(sessionId)!;const end=Date.parse(session.startedAt)+DAY;const times=index===steps.length-1?(conversionsBySession.get(sessionId)??[]).filter(c=>c.type===kind).map(c=>Date.parse(c.paidAt)):(eventsBySession.get(sessionId)??[]).filter(e=>names.includes(e.name)).map(e=>Date.parse(e.occurredAt));const time=times.filter(t=>t>=last&&t<=end).sort((a,b)=>a-b)[0];if(time!==undefined)next.set(sessionId,time)}const count=next.size;const complete=!facts.truncated&&sourceAvailable(facts,'events')&&sourceAvailable(facts,'sessions')&&sourceAvailable(facts,kind==='purchase'?'purchases':'bookings');const failed=events.filter(e=>e.name===stageFailureNames[names[0]!]&&within(tehranDay(e.occurredAt),f)).length;const result={name:names[0]!,count,failureCount:failed>0?failed:null,rate:complete?ratio(count,previous):null,dropOff:complete&&previous>0?1-count/previous:null};previous=count;candidates=next;return result})
}
function cohorts(facts:MarketingFacts,all:MarketingConversion[],selected:MarketingConversion[],f:MarketingFilters):CohortRow[]{
 const users=new Map<string,MarketingConversion[]>();for(const c of all)if(c.userKey!==null){const rows=users.get(c.userKey)??[];rows.push(c);users.set(c.userKey,rows)}
 const keys=new Set(selected.map(c=>c.userKey).filter((k):k is string=>k!==null)),groups=new Map<string,{basis:CohortRow['basis'];month:string;people:Map<string,string>}>()
 for(const key of keys){const rows=users.get(key)??[],certified=rows[0]?.firstPaidAt,observed=rows[0]?.firstObservedPaidAt,first=certified??observed,basis:CohortRow['basis']=certified?'certified_first_payment':'first_observed_payment';if(!first||!rows.some(c=>c.paidAt===first)||rows.some(c=>(certified?c.firstPaidAt:c.firstObservedPaidAt)!==first)||!within(tehranDay(first),f))continue;const month=tehranDay(first).slice(0,7),id=month+':'+basis;let group=groups.get(id);if(!group){group={basis,month,people:new Map()};groups.set(id,group)}group.people.set(key,first)}
 const result:CohortRow[]=[]
 for(const {basis,month,people} of groups.values())for(const horizon of [30,60,90] as const){
  // Followup requires the whole horizon in retained facts and before the selected as-of date.
  const mature=[...people].filter(([,first])=>shiftDay(tehranDay(first),horizon)<=f.to&&shiftDay(tehranDay(first),horizon)<=facts.to&&shiftDay(tehranDay(first),horizon)<tehranDay(facts.generatedAt)&&tehranDay(first)>=facts.from)
  const complete=!facts.truncated&&sourceAvailable(facts,'purchases')&&sourceAvailable(facts,'bookings')&&mature.length>0
  let repeat=0;const history:MarketingConversion[]=[];for(const [key,first]of mature){const rows=(users.get(key)??[]).filter(c=>Date.parse(c.paidAt)>=Date.parse(first)&&Date.parse(c.paidAt)<=Date.parse(first)+horizon*DAY);if(rows.length>1)repeat++;history.push(...rows)}
  result.push({basis,month,horizon,customers:people.size,eligibleCustomers:mature.length,repeatCustomers:complete?repeat:null,repeatRate:complete?ratio(repeat,mature.length):null,netLtv:complete?ratio(completeSum(history,c=>c.netRevenue),mature.length):null,contributionLtv:complete?ratio(completeSum(history,c=>c.contribution),mature.length):null})
 }
 return result.sort((a,b)=>a.month.localeCompare(b.month)||a.basis.localeCompare(b.basis)||a.horizon-b.horizon)
}
function trackingCoverage(facts:MarketingFacts,sessions:MarketingSession[],f:MarketingFilters):MarketingReport['quality']['trackingCoverage']{
 const ids=new Set(sessions.map(s=>s.id)),rows=new Map<string,{page:string;device:string;events:MarketingFacts['events']}>()
 for(const e of unique(facts.events,e=>e.id)){if(e.sessionId===null||!ids.has(e.sessionId)||!within(tehranDay(e.occurredAt),f))continue;const page=e.page??'(unknown)',device=e.device??'unknown',key=JSON.stringify([page,device]);let row=rows.get(key);if(!row){row={page,device,events:[]};rows.set(key,row)}row.events.push(e)}
 const stages=new Set(['view_item','product_view','add_to_cart','begin_checkout','checkout_started','view_vendor','view_service','service_view','vendor_view','booking_start','booking_started','begin_booking','booking_slot_selected','select_slot','select_booking_time','booking_payment_started','begin_booking_payment'])
 return [...rows.values()].map(({page,device,events})=>{const views=events.filter(e=>e.name==='$pageview'),viewSessions=new Set(views.map(e=>e.sessionId)),covered=new Set(events.filter(e=>stages.has(e.name)&&viewSessions.has(e.sessionId)).map(e=>e.sessionId));const count=(names:string[])=>events.filter(e=>names.includes(e.name)).length;return {page,device,pageViews:views.length,sessions:viewSessions.size,itemViews:count(['view_item','product_view']),cartAdds:count(['add_to_cart']),checkouts:count(['begin_checkout','checkout_started']),bookingStarts:count(['booking_start','booking_started','begin_booking']),bookingPayments:count(['booking_payment_started','begin_booking_payment']),failures:events.filter(e=>failureNames.has(e.name)).length,coveredSessions:covered.size,coverageRate:facts.truncated||!sourceAvailable(facts,'events')||page==='(unknown)'||f.vendorId||f.vendorKind||f.city?null:ratio(covered.size,viewSessions.size)}}).sort((a,b)=>a.page.localeCompare(b.page)||a.device.localeCompare(b.device))
}
export function buildMarketingReport(facts:MarketingFacts,spend:AdSpendRow[],filters:MarketingFilters,options:MarketingReportOptions={}):MarketingReport {
 const allSessions=unique(facts.sessions,s=>s.id),bySession=new Map(allSessions.map(s=>[s.id,s])),byAnonymous=new Map<string,MarketingSession[]>(),byUser=new Map<string,MarketingSession[]>()
 for(const session of allSessions){
  if(session.anonymousId!==null){const rows=byAnonymous.get(session.anonymousId)??[];rows.push(session);byAnonymous.set(session.anonymousId,rows)}
  if(session.userKey!=null){const rows=byUser.get(session.userKey)??[];rows.push(session);byUser.set(session.userKey,rows)}
 }
 const all=unique(unique(facts.conversions,c=>`${c.type}:${c.id}`),c=>`${c.type}:${c.paymentId}`).map(c=>{
  const candidates=new Map<string,MarketingSession>()
  if(c.anonymousId!==null)for(const session of byAnonymous.get(c.anonymousId)??[])candidates.set(session.id,session)
  if(c.userKey!==null)for(const session of byUser.get(c.userKey)??[])candidates.set(session.id,session)
  const explicit=c.sessionId!==null?bySession.get(c.sessionId):undefined;if(explicit)candidates.set(explicit.id,explicit)
  // A consented account identity is an attribution link, never a fabricated checkout/session link.
  const row=attributed(c,[...candidates.values()],filters);return !sourceAvailable(facts,'sessions')&&!known(row.source)?{...row,unattributedReason:'sessions_unavailable' as const}:row
 })
 const relevant=all.filter(c=>within(tehranDay(c.paidAt),filters)&&matchDimensions(c,{...filters,source:undefined,campaign:undefined}))
 const attributionComplete=!facts.truncated&&sourceAvailable(facts,'sessions')&&sourceAvailable(facts,'purchases')&&sourceAvailable(facts,'bookings')&&facts.from<=shiftDay(filters.from,-30)&&relevant.every(c=>known(c.source)&&(!filters.campaign||known(c.campaign)))
 const conversions=all.filter(c=>within(tehranDay(c.paidAt),filters)&&matchDimensions(c,filters))
 // Vendor data does not exist on sessions: disclose this instead of guessing a session/vendor link.
 const sessions=allSessions.filter(s=>within(tehranDay(s.startedAt),filters)&&matchDimensions(s,{...filters,vendorId:undefined,vendorKind:undefined,city:undefined}))
 const selectedSpend=spend.filter(s=>within(s.date,filters)&&(!filters.source||s.source===filters.source)&&(!filters.campaign||s.campaign===filters.campaign))
 const spendScope=!filters.device&&!filters.city&&!filters.vendorKind&&!filters.vendorId
 const financeTruncated = options.independentCommerceCoverage && !filters.source && !filters.campaign
  ? commerceRecordsTruncated(facts) : facts.truncated
 const overview=summarize(facts,conversions,sessions,selectedSpend,filters,spendScope,attributionComplete,financeTruncated)
 if(filters.vendorId||filters.vendorKind||filters.city){overview.purchaseConversionRate=null;overview.bookingConversionRate=null}
 let partialSpendSummaries=spendScope&&!hasDailySpendCoverage(selectedSpend,filters)
 const groups=(dimension:'trend'|'campaigns'|'economics'):MarketingGroup[]=>{
  const key=(row:MarketingConversion|MarketingSession|AdSpendRow):string=>dimension==='trend'?bucket('date'in row?row.date:tehranDay('paidAt'in row?row.paidAt:row.startedAt),filters.groupBy):dimension==='campaigns'?JSON.stringify([row.source??'unknown',row.campaign??'unknown']):JSON.stringify(['vendorKind'in row?row.vendorKind:null,'vendorId'in row?row.vendorId:null,'productId'in row?row.productId:null,'serviceId'in row?row.serviceId:null])
  const buckets=new Map<string,{conversions:MarketingConversion[];sessions:MarketingSession[];spend:AdSpendRow[]}>()
  const get=(k:string)=>{let group=buckets.get(k);if(!group){group={conversions:[],sessions:[],spend:[]};buckets.set(k,group)}return group}
  for(const row of conversions)get(key(row)).conversions.push(row)
  if(dimension!=='economics'){for(const row of sessions)get(key(row)).sessions.push(row);for(const row of selectedSpend)get(key(row)).spend.push(row)}
  const complete=attributionComplete&&(dimension!=='campaigns'||relevant.every(c=>known(c.campaign)||direct(c.source)))
  return [...buckets.keys()].sort().map(k=>{
   const group=buckets.get(k)!,period=dimension==='trend'?trendPeriod(k,filters.groupBy,filters):filters,summary=summarize(facts,group.conversions,group.sessions,group.spend,{...filters,...period},spendScope&&dimension!=='economics',complete)
   if(spendScope&&dimension!=='economics'&&!hasDailySpendCoverage(group.spend,period))partialSpendSummaries=true
   if(dimension==='economics'||filters.vendorId||filters.vendorKind||filters.city){summary.purchaseConversionRate=null;summary.bookingConversionRate=null}
   const parts=dimension==='trend'?[]:JSON.parse(k) as (string|null)[]
   return {...summary,key:k,label:dimension==='trend'?k:parts.map(p=>p??'unknown').join(' / '),...(dimension==='campaigns'?{source:parts[0]??'unknown',campaign:parts[1]??'unknown'}:{})}
  })
 }
 const trend=groups('trend'),campaigns=groups('campaigns'),economics=groups('economics')
 const scopedFunnel=(kind:'purchase'|'booking_paid')=>{const steps=funnel(facts,sessions,conversions,kind,filters);return filters.vendorId||filters.vendorKind||filters.city?steps.map(step=>({...step,rate:null,dropOff:null})):steps}
 const warnings:string[]=['Stage failures count only explicit failure events; no observed signal means unknown, not zero. Diagnostic errors and uncertain checkout outcomes remain unclassified.','Tracking coverage is the share of observed pageview sessions with a commerce-stage event on the same page and device; it is not site-wide tracking completeness. Unsupported pages and diagnostic events remain unknown. Failures are observed client signals; outcome-unknown is not proof of a rejected payment.']
 if(partialSpendSummaries)warnings.push('Daily ad-spend coverage is incomplete for one or more summaries; CAC and ROAS are withheld for each summary missing an explicit spend row on any selected day. Observed spend remains a partial imported sum.')
 if(!attributionComplete)warnings.push('Attribution is incomplete across the selected period and business dimensions; CAC and ROAS are withheld, including source/campaign slices with no assigned conversions.')
 if(relevant.some(c=>!known(c.campaign)&&!direct(c.source)))warnings.push('Some conversions have no campaign mapping; campaign CAC and ROAS are withheld.')
 if(facts.truncated)warnings.push('Facts are truncated; totals are partial and financial ratios are unavailable.')
 if(facts.from>shiftDay(filters.from,-30))warnings.push('The full 30-day attribution history is unavailable; CAC and ROAS are withheld.')
 if(!spendScope)warnings.push('Ad spend has no device, city or vendor dimensions; spend and acquisition cost ratios are unavailable for this filter.')
 if(!selectedSpend.length)warnings.push('No imported spend covers this selection; missing spend is not zero.')
 if(filters.vendorId||filters.vendorKind)warnings.push('Sessions lack vendor dimensions; session counts are the broader acquisition population and vendor conversion rates are unavailable.')
 if(filters.vendorId||filters.vendorKind||filters.city)warnings.push('Funnel step counts use the broader session/event population without verified vendor/city scope; funnel rates and drop-off are unavailable for this selection.')
 if(all.some(c=>c.firstPaidAt===null||c.userKey===null))warnings.push('Customer identity or first-payment history is incomplete; customer acquisition and cohort coverage are limited.')
 warnings.push('Conversion counts show observed paid records only; unavailable commerce sources and truncation can make these counts partial.','Conversion-event reconciliation requires the exact payment ID, conversion type and explicitly captured checkout session. Legacy events without payment IDs or callbacks observed on a different session remain unmatched; client telemetry never replaces financial records.','Cohorts separate certified first payment from first observed payment. First observed cohorts never establish new-customer status. Horizons require complete retained followup; immature or unavailable results are unknown. LTV is observed revenue per eligible customer, not a lifetime prediction.','Funnels require ordered steps in the same explicit session within 24 hours; unavailable events are not proof of no activity.','Daily rows only establish calendar coverage; completeness across ad platforms, accounts, campaigns and zero-spend days must be supplied and confirmed by the owner. Missing days are never inferred as zero.')
 for(const source of facts.sources)if(!source.available)warnings.push(`Source unavailable: ${source.id}`)
 const exactEventKeys=new Set(unique(facts.events,e=>e.id).filter(e=>e.paymentId!=null&&e.sessionId!==null&&within(tehranDay(e.occurredAt),filters)).map(e=>JSON.stringify([e.name,e.paymentId,e.sessionId])));const missing=(kind:'purchase'|'booking_paid')=>conversions.filter(c=>c.type===kind&&(c.sessionId===null||!exactEventKeys.has(JSON.stringify([kind,c.paymentId,c.sessionId])))).length
 const range=comparisonRange(filters);let comparison:MarketingReport['comparison']=null
 if(range){if(options.comparisonFacts){
  const previousFacts=options.comparisonFacts,other=buildMarketingReport(previousFacts,spend,{...filters,...range,compare:'none'},{independentCommerceCoverage:options.independentCommerceCoverage})
  const countSources:Partial<Record<keyof MarketingSummary,string[]>>={sessions:['sessions'],purchases:['purchases'],bookings:['bookings'],conversions:['purchases','bookings']}
  const changes=Object.fromEntries((Object.keys(overview) as (keyof MarketingSummary)[]).map(k=>{
   const required=countSources[k],complete=!required||(!facts.truncated&&!previousFacts.truncated&&required.every(kind=>sourceAvailable(facts,kind)&&sourceAvailable(previousFacts,kind)))
   return [k,complete?metricChange(overview[k],other.overview[k]):{absolute:null,percent:null}]
  }))
  comparison={...range,summary:other.overview,changes,sources:previousFacts.sources,truncated:previousFacts.truncated}
 }else warnings.push('Comparison facts are unavailable; comparison has not been estimated.')}
 const budgets=(options.budgets??[]).filter(b=>b.month>=filters.from.slice(0,7)&&b.month<=filters.to.slice(0,7)&&(!filters.source||filters.source===b.source)&&(!filters.campaign||filters.campaign===b.campaign)).map(b=>{const rows=spend.filter(s=>s.date.startsWith(b.month)&&s.date<=filters.to&&s.source===b.source&&(!b.campaign||s.campaign===b.campaign)),cs=all.filter(c=>tehranDay(c.paidAt).startsWith(b.month)&&tehranDay(c.paidAt)<=filters.to&&c.source===b.source&&(!b.campaign||c.campaign===b.campaign)&&matchDimensions(c,{...filters,source:undefined,campaign:undefined}));const actualSpend=spendScope&&rows.length?completeSum(rows,s=>s.cost):null;const start=`${b.month}-01`,end=new Date(Date.UTC(Number(b.month.slice(0,4)),Number(b.month.slice(5,7)),0)).toISOString().slice(0,10),expectedSpendRate=Math.max(0,Math.min(1,(Date.parse(filters.to)-Date.parse(start)+DAY)/(Date.parse(end)-Date.parse(start)+DAY)));const spendRate=ratio(actualSpend,b.budget),sales=cs.filter(c=>c.type==='purchase').length,bookings=cs.filter(c=>c.type==='booking_paid').length;if(facts.from>start)warnings.push(`Budget ${b.id}: full month actuals are unavailable.`);return {...b,actualSpend:facts.from>start?null:actualSpend,sales,bookings,spendRate:facts.from>start?null:spendRate,salesRate:facts.from>start||facts.truncated||!sourceAvailable(facts,'purchases')?null:ratio(sales,b.salesTarget),bookingRate:facts.from>start||facts.truncated||!sourceAvailable(facts,'bookings')?null:ratio(bookings,b.bookingTarget),expectedSpendRate,overPace:spendRate!==null&&facts.from<=start&&spendRate>expectedSpendRate}})
 return {filters,overview,comparison,trend,campaigns,economics,funnels:{purchase:scopedFunnel('purchase'),booking:scopedFunnel('booking_paid')},cohorts:cohorts(facts,all,conversions,filters),budgets,quality:{unclassifiedFailures:unique(facts.events,e=>e.id).filter(e=>failureNames.has(e.name)&&!Object.values(stageFailureNames).includes(e.name)&&e.sessionId!==null&&sessions.some(s=>s.id===e.sessionId)&&within(tehranDay(e.occurredAt),filters)).length,failureEvents:unique(facts.events,e=>e.id).filter(e=>failureNames.has(e.name)&&e.sessionId!==null&&sessions.some(s=>s.id===e.sessionId)&&within(tehranDay(e.occurredAt),filters)).length,trackingCoverage:trackingCoverage(facts,sessions,filters),warnings:[...new Set(warnings)],sources:facts.sources,unattributedConversions:conversions.filter(c=>!known(c.source)).length,missingPurchaseEvents:missing('purchase'),missingBookingEvents:missing('booking_paid'),knownSourceRate:sourceAvailable(facts,'sessions')&&!facts.truncated?ratio(sessions.filter(s=>known(s.source)).length,sessions.length):null,attributionRate:!facts.truncated?ratio(conversions.filter(c=>known(c.source)).length,conversions.length):null,issues:options.issues??[]},annotations:(options.annotations??[]).filter(a=>within(a.at,filters)),details:{conversions,sessions}}
}
export interface PivotResult { rows:{key:string;values:string[];subtotal?:boolean;cells:Record<string,Record<string,number|null>>;totals:Record<string,number|null>}[];columns:{key:string;values:string[]}[];totals:Record<string,number|null> }
/** Additive numeric measures only; ratios must be recomputed from their numerators and denominators. */
export function buildMarketingPivot(data:Record<string,unknown>[],rowDimensions:string[],columnDimensions:string[],measures:string[]):PivotResult {
 const additive=new Set(['sessions','purchases','bookings','conversions','spend','impressions','clicks','cost','gross','discount','refund','refunds','netRevenue','revenue','contribution','directCost','deliveryCost','paymentCost','vendorShare']);if(measures.some(m=>!additive.has(m))||new Set(measures).size!==measures.length)throw new Error('Pivot accepts unique additive measures only');if(rowDimensions.length>4||columnDimensions.length>3||measures.length>8||data.length>10000)throw new Error('Pivot quota exceeded')
 const result:PivotResult={rows:[],columns:[],totals:Object.fromEntries(measures.map(m=>[m,0]))},rows=new Map<string,PivotResult['rows'][number]>(),columns=new Map<string,PivotResult['columns'][number]>()
 const add=(target:Record<string,number|null>,row:Record<string,unknown>)=>{for(const m of measures){const value=row[m];target[m]=target[m]===null||typeof value!=='number'||!Number.isFinite(value)?null:(target[m]??0)+value;if(target[m]!==null&&!Number.isSafeInteger(Math.trunc(target[m]!)))target[m]=null}}
 for(const item of data){
  const rv=rowDimensions.map(k=>String(item[k]??'unknown')),cv=columnDimensions.map(k=>String(item[k]??'unknown')),ck=JSON.stringify(cv)
  if(!columns.has(ck))columns.set(ck,{key:ck,values:cv})
  const paths=[{values:rv,subtotal:false},...rv.slice(0,-1).map((_,index)=>({values:rv.slice(0,index+1),subtotal:true}))]
  for(const path of paths){const rk=JSON.stringify([path.subtotal,path.values]);if(!rows.has(rk))rows.set(rk,{key:rk,values:path.values,subtotal:path.subtotal,cells:{},totals:Object.fromEntries(measures.map(m=>[m,0]))});const row=rows.get(rk)!;if(!row.cells[ck])row.cells[ck]=Object.fromEntries(measures.map(m=>[m,0]));add(row.cells[ck]!,item);add(row.totals,item)}
  add(result.totals,item)
 }
 result.rows=[...rows.values()];result.columns=[...columns.values()];return result
}




