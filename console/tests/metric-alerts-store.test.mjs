import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {saveExploration,updateExploration,listExplorations} from '../server/utils/reportDefinitions.ts'
import {getMetricAlerts,saveMetricAlert,deleteMetricAlert,checkMetricAlerts,readMetricAlert} from '../server/utils/metricAlerts.ts'
const query={dataset:'events',days:7,dimensions:[],measures:['events'],filters:[],sortBy:'events',descending:true,limit:1}
async function fixture(action){
 const folder=await mkdtemp(join(tmpdir(),'tarantula-alerts-'));let project='pastil'
 globalThis.useRuntimeConfig=()=>({projectId:project,reportsFile:join(folder,'reports.json'),alertsFile:join(folder,'alerts.json')})
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{
  const report=await saveExploration({},'Events',query,{kind:'table',measure:'events'})
  const spec={name:'Event floor',reportId:report.id,reportVersion:report.version,operator:'below',threshold:5,intervalMinutes:5,enabled:true}
  await action({spec,report,project:value=>{project=value}})
 }finally{await rm(folder,{recursive:true,force:true})}
}
const table=value=>({query,columns:[{id:'events',type:'number'}],rows:[{events:value}],truncated:false,generatedAt:'2026-11-22T00:00:00Z'})
test('durable alert transitions, pinned reports, rate intervals, acknowledgement and project boundaries',()=>fixture(async({spec,report,project})=>{
 let now=Date.parse('2026-11-22T01:00:00Z'),calls=0,value=0,fail=false
 const source=async()=>{calls++;if(fail)throw Error('unavailable');return table(value)}
 let rule=await saveMetricAlert({},null,spec,0)
 await checkMetricAlerts({},{source,now:()=>now});assert.equal((await getMetricAlerts({})).inbox.length,1)
 await checkMetricAlerts({},{source,now:()=>now});assert.equal(calls,1)
 now+=300000;await checkMetricAlerts({},{source,now:()=>now});assert.equal((await getMetricAlerts({})).inbox.length,1)
 value=8;now+=300000;await checkMetricAlerts({},{source,now:()=>now})
 value=0;now+=300000;await checkMetricAlerts({},{source,now:()=>now});assert.equal((await getMetricAlerts({})).inbox.length,2)
 fail=true;now+=300000;await checkMetricAlerts({},{source,now:()=>now});let state=await getMetricAlerts({});assert.equal(state.rules[0].observation.status,'unavailable');assert.equal(state.rules[0].observation.value,0);assert.equal(state.inbox.length,2)
 await readMetricAlert({},state.inbox[0].id);assert.ok((await getMetricAlerts({})).inbox[0].readAt)
 const changed=await updateExploration({},report.id,'New events',{...query,days:30},report.visualization,1)
 fail=false;now+=300000;const before=calls;await checkMetricAlerts({},{source,now:()=>now});assert.equal(calls,before);assert.equal((await getMetricAlerts({})).rules[0].observation.status,'report_changed')
 await assert.rejects(()=>saveMetricAlert({},rule.id,spec,1),{statusCode:409})
 rule=await saveMetricAlert({},rule.id,{...spec,reportVersion:changed.version},1)
 await assert.rejects(()=>saveMetricAlert({},rule.id,{...spec,reportVersion:changed.version},1),{statusCode:409})
 project('other');assert.deepEqual(await getMetricAlerts({}),{rules:[],inbox:[]});await assert.rejects(()=>deleteMetricAlert({},rule.id,rule.version),{statusCode:404})
 project('pastil');await deleteMetricAlert({},rule.id,rule.version);assert.equal((await getMetricAlerts({})).rules.length,0)
}))
test('in-flight checks cannot overwrite edited rules and a second check never overlaps',()=>fixture(async({spec})=>{
 const rule=await saveMetricAlert({},null,spec,0);let release,started
 const ready=new Promise(resolve=>{started=resolve})
 const checking=checkMetricAlerts({},{source:async()=>{started();return new Promise(resolve=>{release=resolve})}})
 await ready
 assert.equal((await checkMetricAlerts({})).busy,true)
 await saveMetricAlert({},rule.id,{...spec,enabled:false},1)
 release(table(0));await checking
 const state=await getMetricAlerts({});assert.equal(state.rules[0].enabled,false);assert.equal(state.rules[0].observation,null);assert.equal(state.inbox.length,0)
}))
test('bounded timeouts are unavailable, not successful zero alerts',()=>fixture(async({spec})=>{
 await saveMetricAlert({},null,spec,0)
 await checkMetricAlerts({},{budgetMs:5,source:(_event,_query,signal)=>new Promise((_resolve,reject)=>{signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true})})})
 const state=await getMetricAlerts({});assert.equal(state.inbox.length,0);assert.equal(state.rules[0].observation.status,'unavailable');assert.equal(state.rules[0].observation.value,null)
}))

test('a report edit queued after the source snapshot but before alert commit prevents a stale notice',()=>fixture(async({spec,report})=>{
 await saveMetricAlert({},null,spec,0);let reads=0,edit
 await checkMetricAlerts({},{source:async()=>table(0),reports:async event=>{
  const rows=await listExplorations(event)
  if(++reads===2)edit=updateExploration(event,report.id,'Changed under commit',{...query,days:30},report.visualization,1)
  return rows
 }})
 await edit
 const state=await getMetricAlerts({});assert.equal(state.inbox.length,0);assert.equal(state.rules[0].observation.status,'report_changed')
}))

test('twenty-rule quota is enforced and a late response after abort never becomes a successful alert',()=>fixture(async({spec})=>{
 for(let i=0;i<20;i++)await saveMetricAlert({},null,{...spec,name:'Rule '+i,enabled:false},0)
 await assert.rejects(()=>saveMetricAlert({},null,spec,0),{statusCode:409,statusMessage:'alert_limit'})
 const first=(await getMetricAlerts({})).rules[0]
 await saveMetricAlert({},first.id,{...spec,enabled:true},first.version)
 await checkMetricAlerts({},{budgetMs:1,source:async()=>{await new Promise(resolve=>setTimeout(resolve,8));return table(0)}})
 const state=await getMetricAlerts({});assert.equal(state.inbox.length,0);assert.equal(state.rules[0].observation.status,'unavailable')
}))
