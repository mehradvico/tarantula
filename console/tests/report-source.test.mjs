import assert from 'node:assert/strict'
import {test} from 'node:test'
import { fetchReportTable } from '../server/utils/reportSource.ts'
import {parseReportSpec} from '../shared/reports/view.ts'
test('approved business source uses server read key and refuses unfiltered or disconnected business data',async()=>{
 const previous={config:globalThis.useRuntimeConfig,fetch:globalThis.$fetch,error:globalThis.createError}
 let payload={businessAvailable:true,eligibilityFiltered:true,products:[{productId:'7',name:'Product',views:2,cartAdds:1,cartUnits:1,confirmedOrders:1,confirmedUnits:2}]},calls=[]
 globalThis.useRuntimeConfig=()=>({apiBase:'http://api.invalid',readKey:'private-test-read-key',projectId:'pastil'})
 globalThis.createError=opts=>Object.assign(new Error(opts.statusMessage),opts)
 globalThis.$fetch=async(url,options)=>{calls.push({url,options});return payload}
 const spec=parseReportSpec({dataset:'products',days:7,kind:'clinic',columns:['name','views','confirmedOrders'],search:'',sortBy:'views',descending:true,limit:100})
 try {
  const table=await fetchReportTable({},spec)
  assert.equal(table.rows[0].confirmedOrders,1)
  assert.equal(calls[0].url,'http://api.invalid/v1/analytics/vendor-performance')
  assert.deepEqual(calls[0].options.query,{days:7,kind:'store'})
  assert.equal(calls[0].options.headers['X-Tarantula-Read-Key'],'private-test-read-key')
  payload={...payload,eligibilityFiltered:false};await assert.rejects(()=>fetchReportTable({},spec),{statusMessage:'analytics_eligibility_update_required'})
  payload={...payload,eligibilityFiltered:true,businessAvailable:false};await assert.rejects(()=>fetchReportTable({},spec),{statusMessage:'report_source_unavailable'})
  globalThis.useRuntimeConfig=()=>({apiBase:'http://api.invalid',readKey:'test',projectId:'other'})
  await assert.rejects(()=>fetchReportTable({},spec),{statusMessage:'project_not_supported'})
 } finally{globalThis.useRuntimeConfig=previous.config;globalThis.$fetch=previous.fetch;globalThis.createError=previous.error}
})
