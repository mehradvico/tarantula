import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {emptyBiWorkspace} from '../shared/bi/types.ts'
import {defaultExploreQuery} from '../shared/reports/exploration.ts'
import {marketingExploreDatasets} from '../shared/reports/marketingDatasets.ts'
import {authorizeBiQuery,scopeBiCatalog} from '../server/utils/biAccess.ts'

test('native marketing sources remain owner-only for direct and saved queries and disappear from scoped catalogs',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'tarantula-marketing-explore-')),previous={config:globalThis.useRuntimeConfig,error:globalThis.createError,audit:process.env.NUXT_BI_AUDIT_SECRET}
 const state=emptyBiWorkspace();state.policy={enabled:true,revision:1,members:[{uid:1,role:'owner',folders:['unfiled'],rules:[]},{uid:0,role:'analyst',folders:['unfiled'],rules:[{source:'events',columns:['day','events','users'],filters:[]}]}]}
 const file=join(directory,'bi-workspace.json'),event={context:{}}
 globalThis.useRuntimeConfig=()=>({projectId:'pastil',readKey:'private-fixture-key',reportsFile:join(directory,'reports.json'),sessionSecret:''});globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options);process.env.NUXT_BI_AUDIT_SECRET=''
 const save=()=>writeFile(file,JSON.stringify({pastil:[state]}))
 try{
  await save()
  for(const source of marketingExploreDatasets)await assert.rejects(()=>authorizeBiQuery(event,defaultExploreQuery(source.id)),{statusCode:403,statusMessage:'bi_access_denied'})
  assert.deepEqual(await scopeBiCatalog(event,marketingExploreDatasets),[])
  state.policy.members[1].role='viewer';await save();event.context.biExecutingSaved=true
  for(const source of marketingExploreDatasets)await assert.rejects(()=>authorizeBiQuery(event,defaultExploreQuery(source.id)),{statusCode:403,statusMessage:'bi_access_denied'})
  state.policy.members[1].role='owner';await save()
  assert.equal((await scopeBiCatalog(event,marketingExploreDatasets)).length,3)
  assert.equal((await authorizeBiQuery(event,defaultExploreQuery('marketing_conversions'))).query.dataset,'marketing_conversions')
 }finally{globalThis.useRuntimeConfig=previous.config;globalThis.createError=previous.error;if(previous.audit===undefined)delete process.env.NUXT_BI_AUDIT_SECRET;else process.env.NUXT_BI_AUDIT_SECRET=previous.audit;await rm(directory,{recursive:true,force:true})}
})
