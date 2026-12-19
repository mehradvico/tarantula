
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,unlink,rmdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {saveGrowthDraft,publishGrowthConfig} from '../server/utils/growthConfig.ts'
globalThis.defineEventHandler=handler=>handler
globalThis.setHeader=(event,key,value)=>event.responseHeaders[key]=value
globalThis.getHeader=(event,key)=>event.headers[key]
globalThis.getQuery=event=>event.query
globalThis.getRequestIP=()=> 'route-fixture'
globalThis.setResponseStatus=(event,status)=>event.responseStatus=status
globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
const handler=(await import('../server/routes/client/config.get.ts')).default
test('public config response varies by header key and cannot cache a refused key as successful data',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tarantula-public-route-')),file=join(dir,'growth.json')
 globalThis.useRuntimeConfig=()=>({projectId:'pastil',growthFile:file,public:{writeKey:'public-key'},clientOrigins:'https://app.pastil.pet'})
 const event=key=>({headers:{'x-tarantula-key':key,origin:'https://app.pastil.pet'},query:{},responseHeaders:{}})
 try{
  await saveGrowthDraft({},{flags:[]},0);await publishGrowthConfig({},1)
  const ok=event('public-key');assert.equal((await handler(ok)).projectId,'pastil');assert.match(ok.responseHeaders.Vary,/X-Tarantula-Key/i);assert.match(ok.responseHeaders['Cache-Control'],/max-age=60/)
  const bad=event('wrong');const refused=await handler(bad);assert.equal(bad.responseStatus,401);assert.equal(refused.error,'unknown_write_key');assert.equal(bad.responseHeaders['Cache-Control'],'no-store');assert.match(bad.responseHeaders.Vary,/X-Tarantula-Key/i)
 }finally{await unlink(file);await rmdir(dir)}
})

test('browser key-header preflight permits only configured origins',async()=>{
 globalThis.useRuntimeConfig=()=>({clientOrigins:'https://app.pastil.pet'})
 const preflight=(await import('../server/routes/client/config.options.ts')).default
 const event={headers:{origin:'https://app.pastil.pet'},responseHeaders:{}}
 await preflight(event);assert.equal(event.responseStatus,204);assert.equal(event.responseHeaders['Access-Control-Allow-Origin'],'https://app.pastil.pet');assert.equal(event.responseHeaders['Access-Control-Allow-Headers'],'X-Tarantula-Key')
 assert.throws(()=>preflight({headers:{origin:'https://evil.test'},responseHeaders:{}}),{statusCode:403})
})
