import {EventEmitter} from 'node:events'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {defaultExploreQuery} from '../shared/reports/exploration.ts'
import {fetchBiReport} from '../server/utils/biSource.ts'
test('BFF forwards canonical queries with only its private key and maps API availability/saturation',async()=>{
 const before={config:globalThis.useRuntimeConfig,fetch:globalThis.$fetch,error:globalThis.createError}
 const query=defaultExploreQuery();let sent,failure
 globalThis.useRuntimeConfig=()=>({apiBase:'http://api.invalid',readKey:'private-test-key',projectId:'pastil'})
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 globalThis.$fetch=async(url,options)=>{sent={url,options};if(failure)throw {statusCode:failure};return {query,columns:[{id:'day',label:'تاریخ',type:'date'},{id:'events',label:'رویداد',type:'number'},{id:'users',label:'بازدیدکننده',type:'number'}],rows:[],truncated:false,generatedAt:'2026-11-22T12:00:00Z'}}
 try{
  await fetchBiReport({},query);assert.equal(sent.url,'http://api.invalid/v1/reports/query');assert.equal(sent.options.headers['X-Tarantula-Read-Key'],'private-test-key');assert.deepEqual(sent.options.body,query)
  failure=404;await assert.rejects(()=>fetchBiReport({},query),{statusMessage:'bi_api_not_loaded'})
  failure=429;await assert.rejects(()=>fetchBiReport({},query),{statusMessage:'bi_queries_busy'})
  failure=503;await assert.rejects(()=>fetchBiReport({},query),{statusMessage:'bi_source_unavailable'})
 }finally{globalThis.useRuntimeConfig=before.config;globalThis.$fetch=before.fetch;globalThis.createError=before.error}
})

test('BFF disconnect cancels upstream processing and removes its close listener',async()=>{
 const priorConfig=globalThis.useRuntimeConfig,priorFetch=globalThis.$fetch,priorError=globalThis.createError
 const response=new EventEmitter();response.writableEnded=false
 let signal
 globalThis.useRuntimeConfig=()=>({apiBase:'http://api.invalid',readKey:'private-test-key',projectId:'pastil'})
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 globalThis.$fetch=async(_url,options)=>{signal=options.signal;return new Promise((resolve,reject)=>{signal?.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true})})}
 try{
  const pending=fetchBiReport({node:{res:response}},defaultExploreQuery())
  assert.ok(signal);response.emit('close');assert.equal(signal.aborted,true)
  await assert.rejects(pending);assert.equal(response.listenerCount('close'),0)
 }finally{globalThis.useRuntimeConfig=priorConfig;globalThis.$fetch=priorFetch;globalThis.createError=priorError}
})
