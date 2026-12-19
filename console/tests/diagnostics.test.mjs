
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseDiagnosticQuery,parseDiagnosticReport} from '../shared/diagnostics/report.ts'
import {fetchDiagnostics} from '../server/utils/diagnosticsSource.ts'
const query={kind:'errors',days:7,version:null},row={type:'TypeError',script:'/_nuxt/app.js',line:2,column:4,version:'2.0',events:2,users:1,firstSeen:'2026-11-22T00:00:00Z',lastSeen:'2026-11-22T01:00:00Z'}
const payload={...query,events:2,users:1,errors:[row],metrics:[],truncated:false,generatedAt:'2026-11-22T01:30:00Z'}
test('monitoring accepts bounded public versions and projects only safe aggregate fields',()=>{
 assert.deepEqual(parseDiagnosticQuery({kind:'performance',days:'30',version:'2.0',readKey:'hidden'}),{kind:'performance',days:30,version:'2.0'})
 for(const change of [{kind:'raw'},{days:365},{version:'user@example.test'},{version:'v2\n'}])assert.equal(parseDiagnosticQuery({...query,...change}),null)
 const report=parseDiagnosticReport(query,{...payload,userId:'hidden',errors:[{...row,message:'SECRET',stack:'SECRET'}]});assert.ok(report);assert.equal(report.userId,undefined);assert.equal(report.errors[0].message,undefined)
 for(const change of [{events:Number.NaN},{users:3},{errors:[{...row,script:'/alice@example.test/app.js'}]},{errors:[{...row,script:'//host/app.js'}]},{errors:[{...row,lastSeen:'2027-01-01T00:00:00Z'}]}])assert.equal(parseDiagnosticReport(query,{...payload,...change}),null)
 const performance={kind:'performance',days:7,version:null},metric={metric:'ttfb',unit:'ms',version:'2.0',samples:2,users:1,p50:50,p95:100,minimum:20,maximum:100}
 assert.ok(parseDiagnosticReport(performance,{...payload,...performance,errors:[],metrics:[metric]}))
 assert.equal(parseDiagnosticReport(performance,{...payload,...performance,errors:[],metrics:[{...metric,p95:10}]}),null)
})
test('monitoring BFF uses only its private server key and distinguishes missing API, saturation and no data',async()=>{
 globalThis.useRuntimeConfig=()=>({apiBase:'http://server.invalid',readKey:'private-key'})
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 let sent,status=0
 globalThis.$fetch=async(url,options)=>{sent={url,options};if(status)throw {statusCode:status};return payload}
 const report=await fetchDiagnostics({},query);assert.equal(report.events,2);assert.equal(sent.url,'http://server.invalid/v1/diagnostics');assert.equal(sent.options.headers['X-Tarantula-Read-Key'],'private-key');assert.deepEqual(sent.options.query,{kind:'errors',days:7})
 status=404;await assert.rejects(()=>fetchDiagnostics({},query),{statusMessage:'diagnostics_api_not_loaded'});status=429;await assert.rejects(()=>fetchDiagnostics({},query),{statusMessage:'bi_queries_busy'});status=503;await assert.rejects(()=>fetchDiagnostics({},query),{statusMessage:'diagnostics_source_unavailable'})
})
