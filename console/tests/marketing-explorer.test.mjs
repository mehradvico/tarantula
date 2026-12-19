import assert from 'node:assert/strict'
import {test} from 'node:test'
import {defaultExploreQuery,parseExploreQuery,parseBiCatalog,flattenBiReport} from '../shared/reports/exploration.ts'
import {marketingExploreDatasets} from '../shared/reports/marketingDatasets.ts'
import {aggregateMarketingExplore,marketingExploreRange,marketingExploreBucket} from '../shared/reports/marketingExplore.ts'
import {buildExplorePivot} from '../shared/reports/pivot.ts'
import {sumExploreNumbers} from '../shared/reports/numbers.ts'
const query=(dataset,change={})=>parseExploreQuery({...defaultExploreQuery(dataset),from:'2026-01-01',to:'2026-01-31',...change})
const conversion={id:'o1',type:'purchase',paymentId:'p1',paidAt:'2026-01-02T09:00:00Z',source:'search',medium:'cpc',campaign:'winter',device:null,city:null,vendorKind:'shop',vendorId:'v1',status:'paid',netRevenue:12.5,refund:null,contribution:-2.25,userKey:null,sessionId:null,anonymousId:null}
const report=(overrides={})=>({details:{conversions:[conversion],sessions:[]},quality:{sources:[{id:'commerce',available:true},{id:'sessions',available:true}]},...overrides})
const spend={date:'2026-01-02',platform:'ads',account:'main',campaignId:'c1',adGroupId:'',adId:'',source:'search',medium:'cpc',campaign:'winter',impressions:10,clicks:2,cost:0.1,currency:'IRT'}
const input=(overrides={})=>({report:report(),truncated:false,generatedAt:'2026-02-01T00:00:00Z',...overrides})
test('new native datasets preserve approved dimensions and nullable signed IRT money',()=>{
 const q=query('marketing_conversions',{dimensions:['day','source','campaign','vendorKind','vendorId'],measures:['purchases','netRevenue','refund','contribution'],sortBy:'netRevenue'})
 assert.ok(q);assert.equal(q.dimensions.length,5)
 const result=aggregateMarketingExplore(q,input());assert.equal(result.rows[0].purchases,1);assert.equal(result.rows[0].netRevenue,12.5);assert.equal(result.rows[0].refund,null);assert.equal(result.rows[0].contribution,-2.25)
 assert.equal(result.columns.find(column=>column.id==='netRevenue').label.includes('IRT'),true)
 assert.equal(result.rows[0].userKey,undefined);assert.equal(result.rows[0].paymentId,undefined)
 assert.equal(parseExploreQuery({...q,dimensions:['productId']}),null)
 assert.equal(parseExploreQuery({...q,filters:[{field:'contribution',operator:'gte',value:'-2.5'}]}).filters[0].value,'-2.5')
 const payload={...result,rows:result.rows.map(row=>({dimensions:Object.fromEntries(q.dimensions.map(id=>[id,row[id]])),measures:Object.fromEntries(q.measures.map(id=>[id,row[id]]))}))}
 assert.equal(flattenBiReport(q,payload).rows[0].contribution,-2.25)
})
test('source and truncation gaps never masquerade as complete financial values',()=>{
 const q=query('marketing_conversions',{dimensions:[],measures:['purchases','netRevenue'],sortBy:'purchases'})
 const result=aggregateMarketingExplore(q,input({truncated:true}));assert.equal(result.truncated,true);assert.equal(result.rows[0].netRevenue,null);assert.equal(result.rows[0].purchases,1)
 assert.throws(()=>aggregateMarketingExplore(q,input({report:report({quality:{sources:[{id:'commerce',available:false}]}})})),/marketing_source_unavailable/)
 const missing=aggregateMarketingExplore(q,input({report:report({details:{conversions:[{...conversion,netRevenue:null}],sessions:[]}})}));assert.equal(missing.rows[0].netRevenue,null)
})
test('spend is normalized upstream, grouped exactly, and absence of a mapped cost is unavailable',()=>{
 const q=query('marketing_spend',{dimensions:['source','campaign'],measures:['impressions','cost'],sortBy:'cost'})
 const result=aggregateMarketingExplore(q,input({spend:[spend,{...spend,adId:'ad2',cost:0.2}]}));assert.equal(result.rows[0].cost,0.3);assert.equal(result.rows[0].impressions,20)
 assert.throws(()=>aggregateMarketingExplore(q,input({spend:[]})),/marketing_spend_unavailable/)
 assert.throws(()=>aggregateMarketingExplore({...q,filters:[{field:'campaign',operator:'eq',value:'missing'}]},input({spend:[spend]})),/marketing_spend_unavailable/)
 assert.equal(sumExploreNumbers([1.1,2.2]),3.3);assert.equal(sumExploreNumbers([-1.25,2.5]),1.25);assert.equal(sumExploreNumbers([1,null]),null)
})
test('date and dimension predicates apply before grouping and numeric predicates after grouping',()=>{
 const q=query('marketing_conversions',{dimensions:['day','source'],measures:['conversions','netRevenue'],sortBy:'day',groupBy:'month',filters:[{field:'day',operator:'eq',value:'2026-01-02'},{field:'netRevenue',operator:'gte',value:'10.5'}]})
 const result=aggregateMarketingExplore(q,input());assert.equal(result.rows[0].day,'2026-01-01');assert.equal(result.rows.length,1)
 assert.equal(aggregateMarketingExplore({...q,filters:[{field:'netRevenue',operator:'gte',value:'20'}]},input()).rows.length,0)
 assert.equal(marketingExploreBucket('2026-01-09','week'),'2026-01-03')
 assert.deepEqual(marketingExploreRange({...q,from:undefined,to:undefined,days:7},new Date('2026-01-07T23:00:00Z')),{from:'2026-01-02',to:'2026-01-08'})
})
test('native marketing pivot preserves null and negative amounts with numeric subtotals',()=>{
 const q=query('marketing_conversions',{dimensions:['day','source'],measures:['netRevenue','contribution','refund'],sortBy:'day'})
 const result=aggregateMarketingExplore(q,input()),pivot=buildExplorePivot(result,{rows:['source'],columns:['day'],measures:['netRevenue','contribution','refund']})
 assert.equal(pivot.totals.netRevenue,12.5);assert.equal(pivot.totals.contribution,-2.25);assert.equal(pivot.totals.refund,null)
})
test('six-source catalog accepts only declared fields and counts remain nonnegative integers',()=>{
 const old=[{id:'events',label:'Events',description:'Events',dimensions:[{id:'day',label:'Date',type:'date'},{id:'event',label:'Event',type:'text'},{id:'page',label:'Page',type:'path'},{id:'referrer',label:'Referrer',type:'text'},{id:'country',label:'Country',type:'text'}],measures:['events','users','sessions','page_views'].map(id=>({id,label:id,type:'number'}))}]
 const legacy=[...old,{id:'product_sales',label:'Products',description:'Products',dimensions:[{id:'day',label:'Date',type:'date'},{id:'product',label:'Product',type:'text'}],measures:['orders','units'].map(id=>({id,label:id,type:'number'}))},{id:'service_bookings',label:'Bookings',description:'Bookings',dimensions:['day','kind','vendor','service','package'].map(id=>({id,label:id,type:id==='day'?'date':'text'})),measures:[{id:'bookings',label:'Bookings',type:'number'}]}]
 assert.equal(parseBiCatalog({schemaVersion:1,datasets:[...legacy,...marketingExploreDatasets]}).length,6)
 const q=query('marketing_conversions',{dimensions:[],measures:['purchases'],sortBy:'purchases'}),base={query:q,columns:[{id:'purchases',label:'Purchases',type:'number'}],rows:[{dimensions:{},measures:{purchases:-1}}],truncated:false,generatedAt:'2026-02-01T00:00:00Z'}
 assert.throws(()=>flattenBiReport(q,base),/invalid_bi_response/)
 assert.throws(()=>aggregateMarketingExplore({...q,measures:['password']},input()),/invalid_bi_query/)
})

test('marketing calendar ranges reserve attribution history while legacy approved datasets retain 366 days',()=>{
 const marketing=query('marketing_conversions',{from:'2026-01-01',to:'2026-12-31'});assert.equal(marketing,null)
 assert.ok(query('marketing_conversions',{from:'2026-01-01',to:'2026-12-02'}))
 assert.ok(query('events',{from:'2026-01-01',to:'2026-12-31'}))
})


test('an empty truncated pivot withholds every grand total instead of implying zero',()=>{
 const q=query('marketing_conversions',{dimensions:['day','source'],measures:['purchases','netRevenue'],sortBy:'day'}),empty={query:q,columns:[],rows:[],truncated:true,generatedAt:'2026-01-31T00:00:00Z'}
 const pivot=buildExplorePivot(empty,{rows:['source'],columns:['day'],measures:['purchases','netRevenue']})
 assert.equal(pivot.rows.length,0);assert.equal(pivot.totals.purchases,null);assert.equal(pivot.totals.netRevenue,null)
 assert.equal(buildExplorePivot({...empty,truncated:false},{rows:['source'],columns:['day'],measures:['purchases']}).totals.purchases,0)
})
