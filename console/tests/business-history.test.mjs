import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { parseHistoryQuery, parseHistoryReport, historyIdentifier } from '../shared/business/history.ts'
import { safeMarketingString } from '../shared/marketing/validation.ts'
const query={dataset:'orders',from:null,to:null,userId:null,after:null,take:100}
const row={id:'1405090911223344',userKey:'a'.repeat(64),createdAt:'2026-11-27T10:00:00Z',paidAt:null,kind:'Store',vendorId:'7',targetId:'1405090911223344',status:'paid',isPaid:true,amount:123.45,evidence:'recorded_paid'}
const report=()=>({query,total:1,paidCount:1,appliedCount:0,legacyCount:0,unknownAmountCount:0,oldestAt:row.createdAt,newestAt:row.createdAt,rows:[row],nextCursor:null,generatedAt:row.createdAt,currency:'IRT',timeZone:'Asia/Tehran'})
test('all retained history is the default and Tehran dates are paired and real',()=>{
 assert.deepEqual(parseHistoryQuery({dataset:'orders'}),query)
 assert.equal(parseHistoryQuery({dataset:'orders',take:'250',userId:'17'}).take,250)
 for(const change of [{from:'0001-01-01',to:'2026-01-01'},{from:'2026-01-01',to:'9999-12-31'},{from:'2026-01-01'},{from:'2026-02-30',to:'2026-03-01'},{from:'2026-02-01',to:'2026-01-01'},{userId:'0'},{userId:'9223372036854775808'},{take:251},{take:1.5},{after:'https://private.invalid'},{unknown:'name'}])assert.throws(()=>parseHistoryQuery({...query,...change}))
})
test('business timestamp identifiers do not relax free-text contact screening',()=>{
 assert.equal(historyIdentifier(row.id),row.id)
 assert.equal(historyIdentifier('purchase:'+row.id),'purchase:'+row.id)
 assert.throws(()=>safeMarketingString(row.id))
 for(const id of ['09123456789','person@example.com','https://private.invalid','x'.repeat(161)])assert.throws(()=>historyIdentifier(id))
})
test('response preserves decimals and unknown amounts, never tolerates personal or untyped fields',()=>{
 assert.equal(parseHistoryReport(report()).rows[0].amount,123.45)
 assert.equal(parseHistoryReport({...report(),rows:[{...row,amount:null}]}).rows[0].amount,null)
 for(const change of [{amount:Infinity},{amount:'123'},{isPaid:1},{userKey:'09123456789'},{createdAt:'2026-02-30T10:00:00Z'},{status:'person@example.com'},{name:'private name'},{evidence:'success'}])assert.throws(()=>parseHistoryReport({...report(),rows:[{...row,...change}]}))
 for(const change of [{total:-1},{total:1.5},{paidCount:2},{nextCursor:'different'},{rows:Array(251).fill(row)}])assert.throws(()=>parseHistoryReport({...report(),...change}))
})
test('BFF uses owner checks around the upstream await and never exposes its read key',()=>{
 const source=readFileSync(new URL('../server/api/business/history.get.ts',import.meta.url),'utf8'),page=readFileSync(new URL('../app/pages/history.vue',import.meta.url),'utf8')
 assert.ok(source.indexOf('marketingScope(event)')<source.indexOf('await $fetch'))
 assert.ok(source.lastIndexOf('assertMarketingScope(event,scope)')>source.indexOf('await $fetch'))
 for(const expected of ["'no-store'","!=='pastil'",'parseHistoryReport(raw)','timeout:45000','release()'])assert.ok(source.includes(expected))
 assert.ok(!page.includes('readKey'));assert.ok(!page.includes('X-Tarantula-Read-Key'))
 assert.ok(!source.includes('err.data'));assert.ok(!source.includes('error.message'))
})

