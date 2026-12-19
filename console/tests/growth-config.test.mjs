
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,unlink,rmdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {parseGrowthSpec,evaluateFlag,parsePublishedConfig} from '../shared/growth/config.ts'
import {getGrowthConfig,saveGrowthDraft,publishGrowthConfig,rollbackGrowthConfig,publishedGrowthConfig} from '../server/utils/growthConfig.ts'
import {publicConfiguration} from '../server/utils/publicConfig.ts'
const flag={key:'new_checkout',value:true,enabled:true,rollout:100,salt:'stable_salt_1',conditions:{countries:[],languages:[],appVersions:[]}}
test('typed configuration validates only bounded primitives and rejects prototype keys and malformed targets',()=>{
 assert.deepEqual(parseGrowthSpec({flags:[flag],privateKey:'hidden'}),{flags:[flag]})
 for(const change of [{value:{}},{value:Number.NaN},{value:'x'.repeat(1001)},{rollout:101},{rollout:'50'},{key:'constructor'},{key:'__proto__'},{salt:'x'},{conditions:{countries:['IRELAND'],languages:[],appVersions:[]}}])assert.equal(parseGrowthSpec({flags:[{...flag,...change}]}),null)
 assert.equal(parseGrowthSpec({flags:[flag,flag]}),null)
 assert.equal(parseGrowthSpec({flags:Array.from({length:100},(_,i)=>({...flag,key:'flag'+i,value:'آ'.repeat(1000),conditions:{countries:[],languages:[],appVersions:Array.from({length:10},(_,v)=>'v'+v+'x'.repeat(60))}}))}),null)
 const snapshot={schemaVersion:1,projectId:'pastil',version:1,publishedAt:'2026-11-22T00:00:00Z',flags:[flag]}
 assert.ok(parsePublishedConfig(snapshot));assert.equal(parsePublishedConfig({...snapshot,version:0}),null)
})
test('target and rollout evaluation is deterministic, respects types and uses explicit caller defaults',()=>{
 const snapshot={schemaVersion:1,projectId:'pastil',version:1,publishedAt:'2026-11-22T00:00:00Z',flags:[{...flag,rollout:50,conditions:{countries:['IR'],languages:['fa'],appVersions:['2.0']}}]}
 const context={country:'ir',language:'fa-IR',appVersion:'2.0'},values=[]
 for(let i=0;i<1000;i++)values.push(evaluateFlag(snapshot,flag.key,false,context,'subject'+i))
 const count=values.filter(Boolean).length;assert.ok(count>350&&count<650);assert.deepEqual(values,values.map((_,i)=>evaluateFlag(snapshot,flag.key,false,context,'subject'+i)))
 assert.equal(evaluateFlag(snapshot,flag.key,false,{...context,country:'US'},'subject1'),false)
 assert.equal(evaluateFlag(snapshot,flag.key,false,context),false)
 assert.equal(evaluateFlag(snapshot,'constructor','fallback',context,'subject'), 'fallback')
 assert.equal(evaluateFlag({...snapshot,flags:[flag]},flag.key,'default',context,'subject'), 'default')
 assert.equal(evaluateFlag({...snapshot,flags:[{...flag,enabled:false}]},flag.key,false,context,'subject'),false)
})
test('drafts stay private, publish and rollback create immutable snapshots and project-scoped version checks',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tarantula-growth-')),file=join(dir,'growth.json')
 let project='pastil';globalThis.useRuntimeConfig=()=>({projectId:project,growthFile:file,public:{writeKey:'public-key'},clientOrigins:'https://app.pastil.pet'})
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{
  const empty=await getGrowthConfig({});assert.equal(empty.version,0);assert.equal(await publishedGrowthConfig({}),null)
  const draft=await saveGrowthDraft({},{flags:[flag]},0);assert.equal(draft.version,1);assert.equal(await publishedGrowthConfig({}),null)
  const first=await publishGrowthConfig({},1);assert.equal(first.published.version,2);assert.equal((await publishedGrowthConfig({})).flags[0].value,true)
  await assert.rejects(()=>saveGrowthDraft({},{flags:[]},1),{statusCode:409})
  const changed=await saveGrowthDraft({},{flags:[{...flag,value:false}]},2),second=await publishGrowthConfig({},changed.version)
  assert.equal(second.history[0].flags[0].value,true);assert.equal(second.published.flags[0].value,false)
  const restored=await rollbackGrowthConfig({},2,second.version);assert.equal(restored.published.flags[0].value,true);assert.equal(restored.published.version,5)
  let current=restored;for(let i=0;i<22;i++)current=await publishGrowthConfig({},current.version);assert.equal(current.history.length,20);assert.equal(current.history.at(-1).version,current.published.version-1)
  project='other';assert.equal((await getGrowthConfig({})).version,0);assert.equal(await publishedGrowthConfig({}),null)
  await assert.rejects(()=>rollbackGrowthConfig({},2,0),{statusCode:404})
 }finally{await unlink(file);await rmdir(dir)}
})
test('public client config uses only its configured project, valid write key and allowed Origin; no drafts/history',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'tarantula-growth-public-')),file=join(dir,'growth.json')
 globalThis.useRuntimeConfig=()=>({projectId:'pastil',growthFile:file,public:{writeKey:'public-key'},clientOrigins:'https://app.pastil.pet'})
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{
  await saveGrowthDraft({},{flags:[flag]},0)
  await assert.rejects(()=>publicConfiguration({},'public-key','https://app.pastil.pet'),{statusCode:404})
  await publishGrowthConfig({},1);await saveGrowthDraft({},{flags:[{...flag,key:'private_draft'}]},2)
  await assert.rejects(()=>publicConfiguration({},'wrong','https://app.pastil.pet'),{statusCode:401})
  await assert.rejects(()=>publicConfiguration({},'public-key','https://app.pastil.pet.evil.test'),{statusCode:403})
  const published=await publicConfiguration({},'public-key','https://app.pastil.pet')
  assert.equal(published.flags[0].key,'new_checkout');assert.equal(published.history,undefined);assert.equal(published.draft,undefined);assert.equal(published.projectId,'pastil')
 }finally{await unlink(file);await rmdir(dir)}
})
