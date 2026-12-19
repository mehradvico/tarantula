
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,unlink,rmdir} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {defaultDashboardSpec,parseDashboardSpec} from '../shared/dashboards/definition.ts'
import {listDashboards,saveDashboard,removeDashboard} from '../server/utils/dashboardDefinitions.ts'
import {saveExploration} from '../server/utils/reportDefinitions.ts'
import {defaultExploreQuery} from '../shared/reports/exploration.ts'
import {renderDashboard} from '../server/utils/dashboardResults.ts'

test('dashboard layout, periods, references and bounds are validated without accepting query/URL overrides',()=>{
 const spec={...defaultDashboardSpec(),cards:[{id:'card1',reportId:'report1',title:'Visits',query:'DROP'}]}
 assert.ok(parseDashboardSpec(spec));assert.equal(parseDashboardSpec(spec).cards[0].query,undefined)
 for(const change of [{days:365},{columns:4},{cards:[]},{cards:Array.from({length:13},(_,i)=>({id:'c'+i,reportId:'r',title:'t'}))},{cards:[{id:'bad space',reportId:'r',title:'x'}]},{cards:[{id:'a',reportId:'r',title:'<x>'}]},{cards:[spec.cards[0],spec.cards[0]]}])assert.equal(parseDashboardSpec({...spec,...change}),null)
})
test('saved dashboards enforce project scope, references and optimistic versions',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tarantula-dashboard-')),reportsFile=join(dir,'reports.json'),dashboardsFile=join(dir,'dashboards.json')
 let project='pastil';globalThis.useRuntimeConfig=()=>({projectId:project,reportsFile,dashboardsFile});globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{
  const report=await saveExploration({},'Events',defaultExploreQuery(),{kind:'line',measure:'events'}),spec={...defaultDashboardSpec(),cards:[{id:'a',reportId:report.id,title:'Activity'}]}
  const dashboard=await saveDashboard({},'Overview',spec);assert.equal(dashboard.version,1);assert.equal((await listDashboards({})).length,1)
  const next=await saveDashboard({},'Overview',{...spec,days:30},dashboard.id,1);assert.equal(next.version,2);assert.equal(next.createdAt,dashboard.createdAt)
  await assert.rejects(()=>saveDashboard({},'Overview',spec,dashboard.id,1),{statusCode:409})
  await assert.rejects(()=>saveDashboard({},'Unknown',{...spec,cards:[{id:'b',reportId:'missing',title:'Missing'}]}),{statusCode:400})
  project='other';assert.deepEqual(await listDashboards({}),[]);await assert.rejects(()=>removeDashboard({},dashboard.id),{statusCode:404})
  project='pastil';await removeDashboard({},dashboard.id);assert.deepEqual(await listDashboards({}),[])
 }finally{await unlink(reportsFile);await unlink(dashboardsFile);await rmdir(dir)}
})
test('dashboard results share the period, isolate card errors, cap concurrency at two and expose removed reports',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tarantula-dashboard-results-')),file=join(dir,'reports.json')
 globalThis.useRuntimeConfig=()=>({projectId:'pastil',reportsFile:file});globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{
  const reports=[];for(let i=0;i<4;i++)reports.push(await saveExploration({},'R'+i,defaultExploreQuery(),{kind:'table',measure:'events'}))
  let running=0,peak=0;const days=[]
  const source=async(_event,query,signal)=>{running++;peak=Math.max(peak,running);days.push(query.days);const call=days.length;assert.equal(signal.aborted,false);await new Promise(resolve=>setTimeout(resolve,5));running--;if(call===1)throw {statusMessage:'bi_queries_busy'};return {query,columns:[],rows:[],truncated:false,generatedAt:new Date().toISOString()}}
  const board={id:'board',name:'Board',version:1,spec:{...defaultDashboardSpec(),days:30,cards:[...reports.map((report,i)=>({id:'c'+i,reportId:report.id,title:'Card'+i})),{id:'deleted',reportId:'missing',title:'Removed'}]}}
  const result=await renderDashboard({},board,source);assert.equal(peak,2);assert.ok(days.every(day=>day===30));assert.equal(reports[0].query.days,7)
  assert.equal(result.cards[0].error,'bi_queries_busy');assert.ok(result.cards[1].table);assert.equal(result.cards.at(-1).error,'dashboard_report_missing');assert.equal(result.cards.length,5)
 }finally{await unlink(file);await rmdir(dir)}
})
test('a dashboard deadline aborts upstream work and marks pending cards unavailable',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tarantula-dashboard-timeout-')),file=join(dir,'reports.json')
 globalThis.useRuntimeConfig=()=>({projectId:'pastil',reportsFile:file});globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{
  const report=await saveExploration({},'Timed',defaultExploreQuery(),{kind:'table',measure:'events'})
  const source=async(_event,_query,signal)=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('Aborted')),{once:true}))
  const result=await renderDashboard({},{id:'board',name:'Board',version:1,spec:{...defaultDashboardSpec(),cards:[{id:'card',reportId:report.id,title:'Timed'}]}},source,20)
  assert.equal(result.cards[0].error,'dashboard_timeout')
 }finally{await unlink(file);await rmdir(dir)}
})
