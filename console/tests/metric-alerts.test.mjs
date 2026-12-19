import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseAlertSpec,eligibleAlertReport,alertSample,observeAlert,alertDue} from '../shared/growth/alerts.ts'
const spec={name:'Low purchases',reportId:'report-1',reportVersion:2,operator:'below',threshold:5,intervalMinutes:5,enabled:true}
const query={dataset:'product_sales',days:7,dimensions:[],measures:['orders'],filters:[],sortBy:'orders',descending:true,limit:1}
const report={type:'explore',id:'report-1',name:'Orders',version:2,query}
const rule={...spec,id:'rule-1',version:1,createdAt:'2026-11-22T00:00:00Z',updatedAt:'2026-11-22T00:00:00Z',armed:true,observation:null}
const at='2026-11-22T01:00:00Z'
test('alerts validate finite thresholds, pinned report versions and intervals; scalar unfiltered aggregates only',()=>{
 assert.deepEqual(parseAlertSpec({...spec,secret:'not copied'}),spec)
 for(const change of [{operator:['above']},{operator:['below']},{operator:{toString:null}},{threshold:NaN},{threshold:Infinity},{threshold:-1},{threshold:1e13},{intervalMinutes:1},{enabled:'true'},{name:'<script>'},{reportVersion:0}])assert.equal(parseAlertSpec({...spec,...change}),null)
 assert.equal(eligibleAlertReport(report),true)
 assert.equal(eligibleAlertReport({...report,query:{...query,dimensions:['day']}}),false)
 assert.equal(eligibleAlertReport({...report,query:{...query,measures:['orders','units']}}),false)
 assert.equal(eligibleAlertReport({...report,query:{...query,filters:[{field:'orders',operator:'gte',value:'5'}]}}),false)
})
test('a missing/invalid/truncated source never becomes zero; returned zero is valid',()=>{
 const table={query,columns:[{id:'orders',type:'number'}],rows:[{orders:0}],truncated:false}
 assert.equal(alertSample(report,table),0)
 for(const change of [{rows:[]},{rows:[{orders:null}]},{rows:[{orders:'0'}]},{rows:[{orders:NaN}]},{truncated:true},{rows:[{orders:0},{orders:1}]}])assert.equal(alertSample(report,{...table,...change}),undefined)
})
test('one breach notice until a successful recovery; failures preserve state and last real value',()=>{
 const breach=observeAlert(rule,0,at);assert.equal(breach.notify,true);assert.equal(breach.rule.armed,false)
 const again=observeAlert(breach.rule,1,at);assert.equal(again.notify,false)
 const failed=observeAlert(again.rule,undefined,at);assert.equal(failed.notify,false);assert.equal(failed.rule.armed,false);assert.equal(failed.rule.observation.value,1);assert.equal(failed.rule.observation.status,'unavailable')
 const healthy=observeAlert(failed.rule,5,at);assert.equal(healthy.rule.armed,true);assert.equal(healthy.rule.observation.status,'ok')
 assert.equal(observeAlert(healthy.rule,4,at).notify,true)
 assert.equal(observeAlert({...rule,operator:'above'},5,at).notify,false)
 assert.equal(observeAlert({...rule,operator:'above'},6,at).notify,true)
})
test('intervals, disabled rules and clock rollback are explicit',()=>{
 assert.equal(alertDue(rule,Date.parse(at)),true)
 const checked=observeAlert(rule,10,at).rule
 assert.equal(alertDue(checked,Date.parse(at)+299999),false)
 assert.equal(alertDue(checked,Date.parse(at)+300000),true)
 assert.equal(alertDue({...rule,enabled:false},Date.parse(at)),false)
 assert.equal(alertDue(checked,Date.parse(at)-1000),true)
})
