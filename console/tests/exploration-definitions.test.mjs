import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,unlink,rmdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {defaultExploreQuery} from '../shared/reports/exploration.ts'
import {defaultReportSpec} from '../shared/reports/view.ts'
import {listReports,saveReport,listExplorations,saveExploration,updateExploration,explorationHistory} from '../server/utils/reportDefinitions.ts'
test('new explorations preserve old views and retain bounded, optimistic revisions per project',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'tarantula-bi-definitions-')),file=join(folder,'reports.json')
 const before={config:globalThis.useRuntimeConfig,error:globalThis.createError};let project='pastil'
 globalThis.useRuntimeConfig=()=>({projectId:project,reportsFile:file});globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{
  await saveReport({},'Old report',defaultReportSpec())
  let saved=await saveExploration({},'New report',defaultExploreQuery(),{kind:'line',measure:'events'})
  assert.equal((await listReports({})).length,1);assert.equal((await listExplorations({})).length,1);assert.equal(saved.version,1)
  const original=saved.createdAt
  saved=await updateExploration({},saved.id,'Edited report',{...saved.query,days:30},saved.visualization,1)
  assert.equal(saved.createdAt,original);assert.equal(saved.version,2);assert.equal(saved.history[0].query.days,7)
  await assert.rejects(()=>updateExploration({},saved.id,'Stale report',saved.query,saved.visualization,1),{statusCode:409})
  for(let i=0;i<21;i++)saved=await updateExploration({},saved.id,'Edited report',saved.query,saved.visualization,saved.version)
  const history=await explorationHistory({},saved.id);assert.equal(history.revisions.length,20);assert.equal(history.version,23)
  project='other';assert.deepEqual(await listExplorations({}),[]);await assert.rejects(()=>explorationHistory({},saved.id),{statusCode:404})
  project='pastil';assert.equal((await listReports({})).length,1)
 }finally{globalThis.useRuntimeConfig=before.config;globalThis.createError=before.error;try{await unlink(file)}finally{await rmdir(folder)}}
})
