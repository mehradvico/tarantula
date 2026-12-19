import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,dirname,resolve} from 'node:path'
import {listSqlQueries,saveSqlQuery,deleteSqlQuery} from '../server/utils/sqlQueries.ts'
const spec={connectionId:'pastil',sql:'SELECT COUNT_BIG(*) AS count FROM tarantula.AnalyticsEligibleVendors',parameters:[],limit:100}
globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
test('SQL definitions retain bounded revisions and project-scoped optimistic versions, with credentials absent',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'tarantula-sql-queries-'));let project='pastil'
 globalThis.useRuntimeConfig=()=>({projectId:project,sqlQueriesFile:join(folder,'queries.json')})
 try{
  let query=await saveSqlQuery({},null,'Vendors',spec,0);assert.equal(query.version,1);assert.equal(query.spec.connectionString,undefined)
  query=await saveSqlQuery({},query.id,'Vendors30',{...spec,limit:30},1);assert.equal(query.history[0].spec.limit,100);assert.equal(query.version,2)
  await assert.rejects(()=>saveSqlQuery({},query.id,'Stale',spec,1),{statusCode:409})
  for(let i=0;i<22;i++)query=await saveSqlQuery({},query.id,'Current'+i,spec,query.version)
  assert.equal(query.history.length,20);assert.equal(query.history.at(-1).version,query.version-1)
  project='other';assert.deepEqual(await listSqlQueries({}),[]);await assert.rejects(()=>deleteSqlQuery({},query.id,query.version),{statusCode:404})
  project='pastil';await deleteSqlQuery({},query.id,query.version);await assert.rejects(()=>saveSqlQuery({},query.id,'Deleted',spec,query.version),{statusCode:404})
 }finally{assert.equal(resolve(dirname(folder)),resolve(tmpdir()));await rm(folder,{recursive:true,force:true})}
})
