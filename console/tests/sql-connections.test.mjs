import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {sealSqlConnection,openSqlConnection,listSqlConnections,saveSqlConnection,resolveSqlConnection,deleteSqlConnection} from '../server/utils/sqlConnections.ts'

const secret='private-encryption-fixture-key-32bytes',text='Server=approved;Database=metrics;User ID=reader;Password=PRIVATE_FIXTURE_PASSWORD'
globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
test('connection encryption authenticates its project, purpose and bytes; no plaintext or key fallback',()=>{
 const sealed=sealSqlConnection(secret,'a',text);assert.equal(openSqlConnection(secret,'a',sealed),text);assert.ok(!sealed.includes('PRIVATE_FIXTURE'))
 for(const bad of [()=>openSqlConnection(secret,'b',sealed),()=>openSqlConnection('different-secret-at-least32characters','a',sealed),()=>openSqlConnection(secret,'a',sealed.slice(0,-4)+'AAAA'),()=>sealSqlConnection('short','a',text)])assert.throws(bad)
})
test('only metadata is listed; encrypted credentials persist, optimistic edits and deletion cannot resurrect a secret',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'tarantula-sql-connections-')),file=join(folder,'connections.json');let project='pastil',release,started
 globalThis.useRuntimeConfig=()=>({projectId:project,connectionsFile:file,sessionSecret:secret})
 const probe=async()=>({tables:[],truncated:false})
 try{
  assert.equal((await listSqlConnections({}))[0].id,'pastil')
  let saved=await saveSqlConnection({},null,{name:'Replica',connectionString:text,schemas:['analytics']},0,probe)
  assert.equal(saved.connectionString,undefined);assert.equal(saved.cipher,undefined);assert.equal(saved.hasCredential,true)
  assert.ok(!(await readFile(file,'utf8')).includes('PRIVATE_FIXTURE_PASSWORD'));assert.ok(!JSON.stringify(await listSqlConnections({})).includes('Server='))
  assert.equal((await resolveSqlConnection({},saved.id)).connectionString,text)
  saved=await saveSqlConnection({},saved.id,{name:'Updated',connectionString:'',schemas:['analytics']},1,probe);assert.equal(saved.version,2);assert.equal((await resolveSqlConnection({},saved.id)).connectionString,text)
  await assert.rejects(()=>saveSqlConnection({},saved.id,{name:'stale',connectionString:text,schemas:['analytics']},1,probe),{statusCode:409})
  project='other';assert.deepEqual(await listSqlConnections({}),[]);await assert.rejects(()=>resolveSqlConnection({},saved.id),{statusCode:404});await assert.rejects(()=>resolveSqlConnection({},'pastil'),{statusCode:403});project='pastil'
  const ready=new Promise(resolve=>{started=resolve})
  const pending=saveSqlConnection({},saved.id,{name:'Deleted while probing',connectionString:'',schemas:['analytics']},2,async()=>{started();return new Promise(resolve=>{release=resolve})})
  await ready;await deleteSqlConnection({},saved.id,2);release({tables:[],truncated:false});await assert.rejects(()=>pending,{statusCode:404})
  assert.equal((await listSqlConnections({})).length,1)
 }finally{await rm(folder,{recursive:true,force:true})}
})
