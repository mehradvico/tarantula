import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseMarketingAlertSpec,validateMarketingAlertState,marketingAlertSample,observeMarketingAlert,marketingAlertDue,processMarketingAlertDeliveryBatch} from '../shared/marketing/alerts.ts'
const spec={reportId:'marketing_paid',reportVersion:2,metric:'purchases',operator:'below',threshold:5,intervalMinutes:15,cooldownMinutes:60,enabled:true,webhook:false}
const at='2026-11-25T00:00:00Z'
const rule={...spec,id:'rule-a',version:1,ownerUid:7,createdAt:at,updatedAt:at,armed:true,lastNotifiedAt:null,observation:null}
const sources=[{id:'commerce',available:true,lastUpdatedAt:null,error:null},{id:'sessions',available:true,lastUpdatedAt:null,error:null},{id:'events',available:true,lastUpdatedAt:null,error:null}]
function report(){return {filters:{},overview:{sessions:100,purchases:8,bookings:2,conversions:10,spend:200,netRevenue:1000,roas:5,cac:null},comparison:{summary:{sessions:200,purchases:20,bookings:4,conversions:24,spend:100,netRevenue:2000,roas:20,cac:null},sources,truncated:false},quality:{sources,warnings:[]},budgets:[]}}

test('rule contract bounds intervals/cooldowns/versions and refuses arbitrary webhook targets',()=>{
 assert.deepEqual(parseMarketingAlertSpec(spec),spec)
 for(const patch of [{reportVersion:0},{reportId:'foreign'},{metric:'rawSQL'},{operator:'changed'},{threshold:NaN},{threshold:Infinity},{intervalMinutes:14},{intervalMinutes:1441},{cooldownMinutes:14},{cooldownMinutes:10081},{enabled:'true'},{webhook:'https://example.com'},{url:'https://example.com'},{operator:'drop_percent',threshold:-1}])assert.throws(()=>parseMarketingAlertSpec({...spec,...patch}))
})
test('purchase and traffic drops require complete independent comparison sources and positive baseline',()=>{
 const r=report();assert.equal(marketingAlertSample(r,{metric:'purchases',operator:'drop_percent'}),60)
 assert.equal(marketingAlertSample(r,{metric:'sessions',operator:'drop_percent'}),50)
 assert.equal(marketingAlertSample({...r,comparison:null},{metric:'purchases',operator:'drop_percent'}),null)
 assert.equal(marketingAlertSample({...r,comparison:{...r.comparison,truncated:true}},{metric:'purchases',operator:'drop_percent'}),null)
 assert.equal(marketingAlertSample({...r,comparison:{...r.comparison,summary:{...r.comparison.summary,purchases:0}}},{metric:'purchases',operator:'drop_percent'}),null)
 assert.equal(marketingAlertSample({...r,comparison:{...r.comparison,sources:[]}},{metric:'purchases',operator:'drop_percent'}),null)
})
test('session metrics do not claim city or Vendor scopes that the session source cannot resolve',()=>{
 const r=report();for(const filters of [{city:'Tehran'},{vendorId:'3'},{vendorKind:'clinic'}])for(const operator of ['above','below','drop_percent'])assert.equal(marketingAlertSample({...r,filters},{metric:'sessions',operator}),null)
})
test('unavailable and truncated commerce does not turn partial records into exact purchases or zero revenue',()=>{
 const r=report();assert.equal(marketingAlertSample(r,spec),8)
 assert.equal(marketingAlertSample({...r,quality:{sources:sources.map(s=>({...s,available:s.id!=='commerce'})),warnings:[]}},spec),null)
 assert.equal(marketingAlertSample({...r,quality:{sources,warnings:['Facts are truncated; totals are partial.']}},spec),null)
 assert.equal(marketingAlertSample({...r,overview:{...r.overview,netRevenue:null}},{metric:'netRevenue',operator:'below'}),null)
 assert.equal(marketingAlertSample({...r,overview:{...r.overview,netRevenue:0}},{metric:'netRevenue',operator:'below'}),0)
})
test('data-failure alerts measure source availability rather than historical fact-age',()=>{
 const r=report();assert.equal(marketingAlertSample(r,{metric:'sourceUnavailable',operator:'above'}),0)
 r.quality.sources=[{id:'commerce',available:false,lastUpdatedAt:'2000-01-01T00:00:00Z',error:'view_unavailable'}]
 assert.equal(marketingAlertSample(r,{metric:'sourceUnavailable',operator:'above'}),1)
 assert.equal(marketingAlertSample({...r,quality:{sources:[],warnings:[]}},{metric:'sourceUnavailable',operator:'above'}),null)
})
test('spend without conversion is withheld for unknown attribution, missing spend or failed commerce',()=>{
 const r=report();r.overview.conversions=0
 assert.equal(marketingAlertSample(r,{metric:'spendWithoutConversion',operator:'above'}),200)
 for(const warning of ['Attribution is incomplete across the selected period','The full 30-day attribution history is unavailable','Some conversions have no campaign mapping'])assert.equal(marketingAlertSample({...r,quality:{sources,warnings:[warning]}},{metric:'spendWithoutConversion',operator:'above'}),null)
 assert.equal(marketingAlertSample({...r,overview:{...r.overview,spend:null}},{metric:'spendWithoutConversion',operator:'above'}),null)
})
test('budget pace counts only known complete budgets and never manufactures zero from no budgets',()=>{
 const r=report(),query={metric:'budgetOverPace',operator:'above'}
 assert.equal(marketingAlertSample(r,query),null)
 assert.equal(marketingAlertSample({...r,budgets:[{actualSpend:null,spendRate:null,overPace:false}]},query),null)
 assert.equal(marketingAlertSample({...r,budgets:[{actualSpend:30,spendRate:.3,overPace:true},{actualSpend:10,spendRate:.1,overPace:false},{actualSpend:null,spendRate:null,overPace:false}]},query),1)
})
test('edge triggering rearms on known recovery only and cooldown deduplicates flapping',()=>{
 const first=observeMarketingAlert(rule,1,at);assert.equal(first.notify,true);assert.equal(first.rule.armed,false)
 const unknown=observeMarketingAlert(first.rule,null,'2026-11-25T00:15:00Z');assert.equal(unknown.rule.armed,false);assert.equal(unknown.notify,false)
 const healthy=observeMarketingAlert(unknown.rule,8,'2026-11-25T00:30:00Z');assert.equal(healthy.rule.armed,true)
 const cooldown=observeMarketingAlert(healthy.rule,1,'2026-11-25T00:45:00Z');assert.equal(cooldown.notify,false);assert.equal(cooldown.rule.armed,true)
 assert.equal(observeMarketingAlert(cooldown.rule,1,'2026-11-25T01:00:00Z').notify,true)
 assert.equal(observeMarketingAlert(rule,1,at,'report_changed').notify,false)
 assert.equal(marketingAlertDue({...rule,enabled:false},Date.parse(at)),false)
 assert.equal(marketingAlertDue({...rule,observation:{at,status:'ok',value:8}},Date.parse(at)+14*60000),false)
})
test('durable store refuses oversized, duplicate and corrupt notices/deliveries',()=>{
 const state={version:1,rules:[rule],notices:[],deliveries:[]};assert.deepEqual(validateMarketingAlertState(state),state)
 for(const broken of [{...state,rules:[rule,rule]},{...state,rules:Array(21).fill(rule)},{...state,notices:Array(101).fill({})},{...state,deliveries:[{id:'delivery',noticeId:'notice',ruleId:'rule-a',ruleVersion:1,ownerUid:7,reportId:'marketing_paid',reportVersion:2,status:'retrying',updatedAt:at,error:null}]},{...state,rules:[{...rule,ownerUid:-1}]}])assert.throws(()=>validateMarketingAlertState(broken))
})

test('two revoked owners at queue head cannot starve later valid owners; claims remain bounded at two',async()=>{
 const seen=[],rows=[{id:'revoked-a'},{id:'revoked-b'},{id:'valid-a'},{id:'valid-b'},{id:'valid-c'}]
 const attempted=await processMarketingAlertDeliveryBatch(rows,async row=>{seen.push(row.id);return row.id.startsWith('valid')})
 assert.equal(attempted,2);assert.deepEqual(seen,['revoked-a','revoked-b','valid-a','valid-b'])
})
test('delivery batch caps scan cost, deduplicates IDs and respects cancellation before claim',async()=>{
 let calls=0
 assert.equal(await processMarketingAlertDeliveryBatch(Array.from({length:101},(_,i)=>({id:String(i)})),async()=>{calls++;return false}),0);assert.equal(calls,100)
 calls=0;assert.equal(await processMarketingAlertDeliveryBatch([{id:'same'},{id:'same'},{id:'other'}],async()=>{calls++;return false}),0);assert.equal(calls,2)
 const controller=new AbortController();controller.abort();await processMarketingAlertDeliveryBatch([{id:'one'}],async()=>{throw Error('must not claim')},controller.signal)
})
