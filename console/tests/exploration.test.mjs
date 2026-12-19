import assert from 'node:assert/strict'
import {test} from 'node:test'
import {defaultExploreQuery,parseExploreQuery,parseVisualization,flattenBiReport} from '../shared/reports/exploration.ts'
import {barSeries,lineSeries} from '../shared/reports/charts.ts'
test('aggregate inputs allow only approved dimensions/measures, bounded resources and valid filters',()=>{
 const query=defaultExploreQuery();assert.ok(parseExploreQuery(query))
 for(const change of [{dataset:'dbo.Users'},{dimensions:['user_id']},{measures:['password']},{limit:1001},{days:365},{dimensions:['day','page','event','referrer','country','private']},{filters:[{field:'users',operator:'contains',value:'1'}]},{filters:[{field:'day',operator:'eq',value:'2026-02-30'}]}])assert.equal(parseExploreQuery({...query,...change}),null)
 const filtered=parseExploreQuery({...query,filters:[{field:'users',operator:'gte',value:'۱۲'}],project:'other',readKey:'stolen'})
 assert.equal(filtered.filters[0].value,'12');assert.equal(filtered.project,undefined);assert.equal(filtered.readKey,undefined)
 assert.equal(parseVisualization({kind:'line',measure:'events'},query).kind,'line')
 for(const kind of [['line'],['table'],{toString:()=> 'bar'},null,2])assert.equal(parseVisualization({kind,measure:'events'},{...query,dimensions:['page']}),null)
 assert.equal(parseVisualization({kind:'line',measure:'events'},{...query,dimensions:['page']}),null)
})
test('API output is projected to approved columns; invalid or unsafe metrics fail explicitly',()=>{
 const query=defaultExploreQuery(),payload={query,columns:[{id:'day',label:'تاریخ',type:'date'},{id:'events',label:'رویداد',type:'number'},{id:'users',label:'بازدیدکننده',type:'number'}],rows:[{dimensions:{day:'2026-11-20',user_id:'private'},measures:{events:4,users:2}}],truncated:false,generatedAt:'2026-11-22T12:00:00Z'}
 const table=flattenBiReport(query,payload);assert.deepEqual(table.rows,[{day:'2026-11-20',events:4,users:2}])
 assert.throws(()=>flattenBiReport(query,{...payload,rows:[{dimensions:{day:'2026-11-20'},measures:{events:Number.NaN,users:2}}]}),/invalid_bi_response/)
 assert.throws(()=>flattenBiReport(query,{...payload,query:{...query,dataset:'product_sales'}}),/invalid_bi_response/)
})
test('bar charts compare with the largest row, and line charts leave missing dates as gaps',()=>{
 const rows=[{day:'2026-11-20',events:2},{day:'2026-11-22',events:4},{day:'2026-11-23',events:0}]
 const bars=barSeries(rows,'day','events');assert.deepEqual(bars.map(row=>row.ratio),[.5,1,0])
 const line=lineSeries(rows,'day','events');assert.equal(line.points.length,3);assert.equal(line.paths.length,2)
 assert.ok(line.paths[0].startsWith('M'));assert.ok(!line.paths[0].includes('L'));assert.ok(line.paths[1].includes('L'))
 assert.deepEqual(barSeries([],'day','events'),[])
 assert.ok(lineSeries([{day:'2026-11-20',events:0}],'day','events').points.every(row=>Number.isFinite(row.x)&&Number.isFinite(row.y)))
})


test('custom Tehran calendar ranges and five approved grouping dimensions survive canonicalization',()=>{
 const raw={...defaultExploreQuery(),from:'2026-01-01',to:'2026-12-31',groupBy:'week',dimensions:['day','page','event','referrer','country']}
 const parsed=parseExploreQuery(raw);assert.ok(parsed);assert.equal(parsed.from,raw.from);assert.equal(parsed.to,raw.to);assert.equal(parsed.groupBy,'week');assert.equal(parsed.dimensions.length,5)
 for(const change of [{from:'2026-02-30'},{to:'2027-01-02'},{from:'2026-12-31',to:'2026-01-01'},{to:undefined},{from:null},{groupBy:'week; DROP TABLE'},{groupBy:{toString:()=> 'day'}},{dimensions:['day','event','event']}])assert.equal(parseExploreQuery({...raw,...change}),null)
 const legacy=parseExploreQuery({...defaultExploreQuery(),from:null,to:null,groupBy:null});assert.deepEqual(legacy,defaultExploreQuery())
 const leap=parseExploreQuery({...raw,from:'2024-01-01',to:'2024-12-31'});assert.ok(leap)
 assert.equal(parseExploreQuery({...raw,from:'2024-01-01',to:'2025-01-01'}),null)
 const bookings=parseExploreQuery({...defaultExploreQuery('service_bookings'),dimensions:['day','kind','vendor','service','package']});assert.equal(bookings.dimensions.length,5)
 assert.equal(parseExploreQuery({...defaultExploreQuery('product_sales'),dimensions:['day','product','vendor']}),null)
})

test('custom range and bucket echoed by API must exactly match requested query',()=>{
 const query={...defaultExploreQuery(),from:'2026-01-01',to:'2026-01-31',groupBy:'month'},payload={query,columns:[{id:'day',label:'تاریخ',type:'date'},{id:'events',label:'رویداد',type:'number'},{id:'users',label:'کاربر',type:'number'}],rows:[{dimensions:{day:'2026-01-01'},measures:{events:4,users:2}}],truncated:false,generatedAt:'2026-02-01T00:00:00Z'}
 assert.equal(flattenBiReport(query,payload).query.groupBy,'month')
 assert.throws(()=>flattenBiReport(query,{...payload,query:{...query,from:'2026-01-02'}}),/invalid_bi_response/)
 assert.throws(()=>flattenBiReport(query,{...payload,query:{...query,groupBy:'week'}}),/invalid_bi_response/)
})

test('weekly and monthly lines connect consecutive buckets but preserve missing buckets',()=>{
 const weekly=[{day:'2026-01-03',events:2},{day:'2026-01-10',events:3},{day:'2026-01-24',events:4}]
 assert.equal(lineSeries(weekly,'day','events','week').paths.length,2)
 assert.ok(lineSeries(weekly,'day','events','week').paths[0].includes(' L'))
 const monthly=[{day:'2026-01-01',events:2},{day:'2026-02-01',events:3},{day:'2026-04-01',events:4}]
 assert.equal(lineSeries(monthly,'day','events','month').paths.length,2)
})
