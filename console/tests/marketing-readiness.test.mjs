import assert from 'node:assert/strict'
import {test} from 'node:test'
import {marketingSourceDiagnostic,marketingSpendCoverage} from '../shared/marketing/readiness.ts'
const filters={from:'2026-11-01',to:'2026-11-03',groupBy:'day',compare:'none',attribution:'last_non_direct'}
const row={date:'2026-11-01',source:'newsletter',campaign:'autumn'}
test('spend coverage counts supplied calendar days once and never fills absent days with zero',()=>{
 assert.deepEqual(marketingSpendCoverage(null,filters),{available:false,applicable:true,expectedDays:3,coveredDays:0,missingDays:3,rowCount:0,sourceCampaigns:0})
 const coverage=marketingSpendCoverage([row,{...row,campaign:'other'},{...row,date:'2026-11-03'},{...row,date:'2026-10-31'}],filters)
 assert.equal(coverage.rowCount,3);assert.equal(coverage.coveredDays,2);assert.equal(coverage.missingDays,1);assert.equal(coverage.sourceCampaigns,2)
 assert.equal(marketingSpendCoverage([row],{...filters,source:'other'}).coveredDays,0)
 assert.equal(marketingSpendCoverage([row],{...filters,city:'تهران'}).applicable,false)
})
test('every public financial diagnostic retains exact code and an actionable explanation without exposing raw provider details',()=>{
 for(const code of ['identity_key_unavailable','not_connected','project_not_connected','view_unavailable','read_unavailable','sql_view_missing','sql_column_missing','sql_permission_denied','sql_login_failed','sql_timeout','sql_database_unavailable','sql_connection_failed','sql_data_type_error','sql_view_invalid','sql_read_failed','commerce_mapping_failed','commerce_read_failed']){
  const result=marketingSourceDiagnostic({id:'commerce',error:code});assert.equal(result.code,code);assert.ok(result.title.length>10);assert.ok(result.action.length>30);assert.ok(!result.title.includes('تشخیص‌داده‌نشده'))
 }
 const missing=marketingSourceDiagnostic({id:'commerce',error:'sql_view_missing'}),denied=marketingSourceDiagnostic({id:'commerce',error:'sql_permission_denied'})
 assert.notEqual(missing.title,denied.title)
 assert.ok(missing.action.includes('tarantula.MarketingConversions'))
 const privateError='Server=private;Password=secret'
 assert.equal(marketingSourceDiagnostic({id:'commerce',error:privateError}).code,null)
 assert.ok(!JSON.stringify(marketingSourceDiagnostic({id:'commerce',error:privateError})).includes(privateError))
})
