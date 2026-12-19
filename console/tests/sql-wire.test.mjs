import assert from 'node:assert/strict'
import {test} from 'node:test'
import {EventEmitter} from 'node:events'
import {parseSqlRequest,parseSqlSchema,parseSqlReport} from '../shared/reports/sql.ts'
import {fetchSqlSchema,fetchSqlQuery} from '../server/utils/sqlSource.ts'
const spec={connectionId:'pastil',sql:'SELECT @n AS amount',parameters:[{name:'n',type:'number',value:'1e-7'}],limit:100}
const result={data:{columns:[{name:'amount',type:'number'}],rows:[['9007199254740993.1234567890']],truncated:false,truncatedCells:false},generatedAt:'2026-11-22T00:00:00Z'}
globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
test('SQL wire validates bounded typed parameters and exact result strings without coercion',()=>{
 assert.deepEqual(parseSqlRequest({...spec,readKey:'never-copied',project:'other'}),spec)
 for(const parameters of [[{name:'x',type:'number',value:'1e-40'}],[{name:'x',type:'number',value:'1000000000000.0000001'}],[{name:'x',type:'number',value:'NaN'}],[{name:'__tk_limit',type:'number',value:'1'}]])assert.equal(parseSqlRequest({...spec,parameters}),null)
 assert.equal(parseSqlReport(spec,result).data.rows[0][0],'9007199254740993.1234567890')
 assert.equal(parseSqlReport(spec,{...result,data:{...result.data,rows:[[9007199254740992]]}}),null)
 assert.equal(parseSqlReport(spec,{...result,data:{...result.data,columns:[{name:'x',type:['number']}]}}),null)
 assert.equal(parseSqlReport(spec,{...result,data:{...result.data,rows:[['x'.repeat(4001)]]}}),null)
 assert.ok(parseSqlSchema({tables:[{schema:'analytics',name:'Orders',columns:[{name:'amount',type:'decimal',nullable:true}]}],truncated:false}))
})
test('SQL BFF binds only its private key, passes credentials only in the private body and aborts on disconnect',async()=>{
 const before=globalThis.fetch;globalThis.useRuntimeConfig=()=>({apiBase:'http://server.invalid',readKey:'private-test'})
 const response=new EventEmitter();response.writableEnded=false;let captured
 globalThis.fetch=async(url,options)=>{captured={url,options};return new Response(JSON.stringify(result),{status:200})}
 try{
  await fetchSqlQuery({node:{res:response}},null,spec)
  assert.equal(captured.url,'http://server.invalid/v1/bi/sql');assert.equal(captured.options.headers['X-Tarantula-Read-Key'],'private-test');assert.equal(JSON.parse(captured.options.body).connectionId,undefined);assert.equal(response.listenerCount('close'),0)
  let began;const ready=new Promise(resolve=>{began=resolve})
  globalThis.fetch=async(_url,options)=>{began();return new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))}
  const pending=fetchSqlQuery({node:{res:response}},null,spec);await ready;response.emit('close');await assert.rejects(()=>pending);assert.equal(response.listenerCount('close'),0)
 }finally{globalThis.fetch=before}
})
test('SQL BFF rejects oversized wire responses and distinguishes missing API from empty schema',async()=>{
 const before=globalThis.fetch;globalThis.useRuntimeConfig=()=>({apiBase:'http://server.invalid',readKey:'private-test'})
 try{
  globalThis.fetch=async()=>new Response('{}',{status:404});await assert.rejects(()=>fetchSqlSchema({},null),{statusMessage:'sql_api_not_loaded'})
  globalThis.fetch=async()=>new Response(JSON.stringify({tables:[],truncated:false}));assert.deepEqual(await fetchSqlSchema({},null),{tables:[],truncated:false})
  globalThis.fetch=async()=>new Response('x'.repeat(2400000));await assert.rejects(()=>fetchSqlQuery({},null,spec),{statusMessage:'sql_response_too_large'})
 }finally{globalThis.fetch=before}
})
