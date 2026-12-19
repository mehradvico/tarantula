import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,unlink,rmdir,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {listReports,saveReport,removeReport} from '../server/utils/reportDefinitions.ts'
import {defaultReportSpec} from '../shared/reports/view.ts'
test('saved reports survive file reads and concurrent writes, with isolated project namespaces',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tarantula-report-definitions-')),file=join(dir,'reports.json')
 const priorConfig=globalThis.useRuntimeConfig,priorError=globalThis.createError
 let project='pastil'
 globalThis.useRuntimeConfig=()=>({reportsFile:file,projectId:project})
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{
  const first=await saveReport({},'Report A',defaultReportSpec())
  await Promise.all([saveReport({},'Report B',defaultReportSpec('pages')),saveReport({},'Report C',defaultReportSpec('event_types'))])
  assert.equal((await listReports({})).length,3)
  assert.equal(JSON.parse(await readFile(file,'utf8')).pastil.length,3)
  await assert.rejects(()=>saveReport({},'Report A',defaultReportSpec()),{statusCode:409})
  project='other';assert.deepEqual(await listReports({}),[])
  await saveReport({},'Report A',defaultReportSpec());assert.equal((await listReports({})).length,1)
  await assert.rejects(()=>removeReport({},first.id),{statusCode:404})
  project='pastil';await removeReport({},first.id);assert.equal((await listReports({})).length,2)
 }finally{
  globalThis.useRuntimeConfig=priorConfig;globalThis.createError=priorError
  try{await unlink(file)}finally{await rmdir(dir)}
 }
})
