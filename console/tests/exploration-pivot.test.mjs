import assert from 'node:assert/strict'
import {test} from 'node:test'
import {defaultExploreQuery} from '../shared/reports/exploration.ts'
import {buildExplorePivot} from '../shared/reports/pivot.ts'
const table=(rows,overrides={})=>({query:{...defaultExploreQuery(),dimensions:['day','event'],measures:['events','users']},columns:[],rows,truncated:false,generatedAt:'2026-01-31T00:00:00Z',...overrides})
const spec={rows:['event'],columns:['day'],measures:['events','users']}
test('native pivot supports multiple measures and withholds sums of distinct counts',()=>{
 const report=table([{day:'2026-01-01',event:'view',events:4,users:3},{day:'2026-01-02',event:'view',events:2,users:2}]),pivot=buildExplorePivot(report,spec)
 assert.equal(pivot.columns.length,2);assert.equal(pivot.rows[0].totals.events,6);assert.equal(pivot.rows[0].totals.users,null)
 assert.equal(pivot.rows[0].cells[JSON.stringify(['2026-01-01'])].users,3)
 assert.deepEqual(pivot.nonAdditive,['users']);assert.equal(pivot.totals.events,6);assert.equal(pivot.totals.users,null)
})
test('hidden dimensions and repeated aggregate rows cannot fabricate an exact distinct pivot cell',()=>{
 const report=table([{day:'2026-01-01',event:'view',events:4,users:3},{day:'2026-01-01',event:'view',events:2,users:2}]),pivot=buildExplorePivot(report,spec)
 assert.equal(pivot.rows[0].cells[pivot.columns[0].key].events,6)
 assert.equal(pivot.rows[0].cells[pivot.columns[0].key].users,null)
})
test('truncation, width budgets and invalid axes fail without fake totals',()=>{
 const report=table([{day:'2026-01-01',event:'view',events:4,users:3}],{truncated:true}),pivot=buildExplorePivot(report,spec)
 assert.equal(pivot.totals.events,null);assert.equal(pivot.rows[0].totals.events,null);assert.equal(pivot.rows[0].cells[pivot.columns[0].key].events,null)
 assert.throws(()=>buildExplorePivot(report,{...spec,columns:['event']}),/pivot_invalid/)
 assert.throws(()=>buildExplorePivot(report,{...spec,measures:['password']}),/pivot_invalid/)
 const wide=table(Array.from({length:13},(_,i)=>({day:`2026-01-${String(i+1).padStart(2,'0')}`,event:'view',events:1,users:1})))
 assert.throws(()=>buildExplorePivot(wide,spec),/pivot_too_wide/)
})
test('multiple row dimensions produce parent subtotals with additive amounts only',()=>{
 const report=table([{day:'2026-01-01',event:'view',events:4,users:3},{day:'2026-01-02',event:'view',events:2,users:2}]),pivot=buildExplorePivot(report,{rows:['event','day'],columns:[],measures:['events','users']})
 const subtotal=pivot.rows.find(row=>row.subtotal);assert.equal(subtotal.totals.events,6);assert.equal(subtotal.totals.users,null)
})
