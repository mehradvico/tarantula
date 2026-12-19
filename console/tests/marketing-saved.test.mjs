import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {parseSavedMarketingSpec,resolveSavedMarketingFilters,validateSavedMarketingState} from '../shared/marketing/saved.ts'
import {readMarketingSaved,changeMarketingSaved} from '../server/utils/marketingSaved.ts'
import {listReports} from '../server/utils/reportDefinitions.ts'
import {allBiContent,biDefinition} from '../server/utils/biContent.ts'
import {biContentFingerprint} from '../server/utils/biFingerprint.ts'
import {mutateBiState} from '../server/utils/biState.ts'
const filters={from:'2026-11-01',to:'2026-11-25',groupBy:'day',compare:'none',attribution:'last_non_direct',source:'newsletter'}
const spec={board:'overview',filters,range:{mode:'rolling',days:30}}
test('saved ranges resolve Tehran calendar boundaries and reject unsupported dimensions/configuration',()=>{
 assert.equal(resolveSavedMarketingFilters(spec,new Date('2026-11-25T21:00:00Z')).to,'2026-11-26')
 assert.equal(resolveSavedMarketingFilters(spec,new Date('2026-11-25T21:00:00Z')).from,'2026-10-28')
 assert.deepEqual(resolveSavedMarketingFilters({...spec,range:{mode:'fixed'}}),filters)
 for(const change of [{board:'other'},{range:{mode:'rolling',days:337}},{range:{mode:'rolling',days:0}},{range:{mode:'fixed',days:30}},{rawSql:'select 1'},{filters:{...filters,userKey:'secret'}}])assert.throws(()=>parseSavedMarketingSpec({...spec,...change}))
 assert.throws(()=>validateSavedMarketingState({version:0,reports:[],extra:true}))
})
async function fixture(action){
 const folder=await mkdtemp(join(tmpdir(),'marketing-saved-'));let project='pastil'
 globalThis.useRuntimeConfig=()=>({projectId:project,reportsFile:join(folder,'reports.json'),dashboardsFile:join(folder,'dashboards.json'),sqlQueriesFile:join(folder,'queries.json')})
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 try{await action({project:value=>{project=value}})}finally{await rm(folder,{recursive:true,force:true})}
}
test('saved definitions enforce CAS, five defaults idempotence, audit-compatible separate storage, and fingerprints',()=>fixture(async({project})=>{
 let state=await readMarketingSaved({});assert.equal(state.version,0)
 state=await changeMarketingSaved({},{expectedVersion:0,action:'save_defaults',spec})
 assert.equal(state.reports.length,5);assert.equal(new Set(state.reports.map(row=>row.spec.board)).size,5)
 const ids=state.reports.map(row=>row.id),oldVersions=state.reports.map(row=>row.version)
 await assert.rejects(()=>changeMarketingSaved({},{expectedVersion:0,action:'save_defaults',spec}),{statusCode:409})
 state=await changeMarketingSaved({},{expectedVersion:state.version,action:'save_defaults',spec})
 assert.deepEqual(state.reports.map(row=>row.id),ids);assert.deepEqual(state.reports.map(row=>row.version),oldVersions)
 assert.deepEqual(await listReports({}),[])
 const content=await allBiContent({});assert.equal(content.length,5);assert.ok(content.every(row=>row.kind==='report'&&row.href.startsWith('/marketing?saved=')))
 const saved=state.reports[0],fingerprint=await biContentFingerprint({},'report',saved.id)
 assert.equal((await biDefinition({},'report',saved.id)).type,'marketing')
 state=await changeMarketingSaved({},{expectedVersion:state.version,action:'save',id:saved.id,expectedReportVersion:saved.version,name:saved.name,spec:{...saved.spec,filters:{...filters,source:'organic'}}})
 assert.notEqual(await biContentFingerprint({},'report',saved.id),fingerprint)
 assert.equal(state.reports[0].history.length,1)
 await assert.rejects(()=>changeMarketingSaved({},{expectedVersion:state.version,action:'save',id:saved.id,expectedReportVersion:saved.version,name:saved.name,spec}),{statusCode:409})
 project('different');assert.equal((await readMarketingSaved({})).reports.length,0)
 project('pastil');assert.equal((await readMarketingSaved({})).reports.length,5)
}))
test('quota/name failures leave persisted state unchanged and delete/recreate cannot revive old version pins',()=>fixture(async()=>{
 let state=await readMarketingSaved({})
 for(let index=0;index<20;index++)state=await changeMarketingSaved({},{expectedVersion:state.version,action:'save',name:'Saved '+index,spec})
 const current=state
 await assert.rejects(()=>changeMarketingSaved({},{expectedVersion:state.version,action:'save',name:'Overflow',spec}),{statusCode:409})
 assert.equal((await readMarketingSaved({})).version,current.version)
 await assert.rejects(()=>changeMarketingSaved({},{expectedVersion:state.version,action:'save',name:'Saved 0',spec}),{statusCode:409})
 const row=state.reports[0]
 state=await changeMarketingSaved({},{expectedVersion:state.version,action:'remove',id:row.id,expectedReportVersion:row.version})
 state=await changeMarketingSaved({},{expectedVersion:state.version,action:'save',name:row.name,spec})
 const recreated=state.reports.find(item=>item.name===row.name)
 assert.notEqual(recreated.id,row.id);assert.ok(recreated.version>row.version)
}))
test('concurrent writers cannot both win a stale global version and revoked owners cannot read or edit saved specs',()=>fixture(async()=>{
 const writes=await Promise.allSettled(['One','Two'].map(name=>changeMarketingSaved({},{expectedVersion:0,action:'save',name,spec})))
 assert.equal(writes.filter(row=>row.status==='fulfilled').length,1)
 assert.equal(writes.filter(row=>row.status==='rejected'&&row.reason.statusCode===409).length,1)
 assert.equal((await readMarketingSaved({})).reports.length,1)
 await mutateBiState({},0,'policy.save',workspace=>{workspace.policy={enabled:true,revision:1,members:[{uid:1,role:'owner',folders:[],rules:[]}]}})
 await assert.rejects(()=>readMarketingSaved({}),{statusCode:403})
 await assert.rejects(()=>changeMarketingSaved({},{expectedVersion:1,action:'save',name:'Blocked',spec}),{statusCode:403})
}))
