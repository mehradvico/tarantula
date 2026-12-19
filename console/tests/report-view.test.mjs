import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseReportSpec, buildReportTable, reportCsv } from '../shared/reports/view.ts'
const input = (extra={}) => ({dataset:'event_types',days:7,kind:'clinic',columns:['name','count'],search:'',sortBy:'count',descending:true,limit:100,...extra})
test('report definitions accept only approved datasets, columns, days, bounds and service kinds',()=>{
 assert.ok(parseReportSpec(input()))
 for(const extra of [{dataset:'https://evil.invalid'}, {dataset:'__proto__'},{columns:['token']},{days:999},{limit:1001},{columns:['name','name']},{sortBy:'private'},{search:'x'.repeat(201)},{kind:'sa'}])assert.equal(parseReportSpec(input(extra)),null)
 const spec=parseReportSpec(input({projectId:'other',endpoint:'http://evil.invalid'}))
 assert.equal(spec.projectId,undefined);assert.equal(spec.endpoint,undefined)
})
test('filtering, sorting and projection preserve row-level unique metrics without inventing totals',()=>{
 const spec=parseReportSpec(input({dataset:'daily',columns:['day','users'],sortBy:'users',limit:1}))
 const table=buildReportTable(spec,[{day:'2026-11-20',users:3,sessions:4,pageViews:6,events:10},{day:'2026-11-21',users:5,sessions:7,pageViews:8,events:11}])
 assert.deepEqual(table.rows,[{day:'2026-11-21',users:5}]);assert.equal(table.truncated,true);assert.equal(table.matchedRows,2)
 assert.equal(table.totals,undefined)
 const searched=buildReportTable(parseReportSpec(input({search:'Click'})),[{name:'click',count:2},{name:'view_item',count:8}])
 assert.deepEqual(searched.rows,[{name:'click',count:2}]);assert.equal(searched.sourceLimited,true)
})
test('CSV quotes data, preserves Unicode and guards spreadsheet formula injection',()=>{
 const spec=parseReportSpec(input())
 const table=buildReportTable(spec,[{name:'\t=HYPERLINK("https://evil.invalid")',count:3},{name:'محصول, "ویژه"',count:2}])
 const csv=reportCsv(table,label=>label)
 assert.ok(csv.startsWith('\ufeff'))
 assert.ok(csv.includes("'\t=HYPERLINK"));assert.ok(csv.includes('""ویژه""'))
 assert.ok(!csv.includes('undefined'))
})

test('unknown numeric values fail rather than becoming fake zero metrics',()=>{
 const spec=parseReportSpec(input())
 assert.throws(()=>buildReportTable(spec,[{name:'click',count:undefined}]),/invalid_report_data/)
 assert.throws(()=>buildReportTable(spec,[{name:'click',count:Number.NaN}]),/invalid_report_data/)
})
