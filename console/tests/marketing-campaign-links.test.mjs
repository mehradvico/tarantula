import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { campaignDate, campaignLinkUrl, campaignLinkName, parseCampaignLink, validateCampaignLinkState } from '../shared/marketing/campaignLinks.ts'
import { readCampaignLinks, changeCampaignLinks, readCampaignLinkSessions } from '../server/utils/marketingCampaignLinks.ts'

const input = { destination:'https://example.com/products',source:'instagram',medium:'paid-social',campaign:'winter-sale',campaignId:'winter-2026',content:'story-a',owner:'growth',campaignDate:'2026-11-28' }
test('builder emits all five exact UTM tags and keeps ownership metadata out of published URLs', () => {
  const url = new URL(campaignLinkUrl(input))
  assert.deepEqual([...url.searchParams], [['utm_source','instagram'],['utm_medium','paid-social'],['utm_campaign','winter-sale'],['utm_id','winter-2026'],['utm_content','story-a']])
  assert.equal(campaignLinkName(input),'2026-11-28_growth_winter-sale_instagram_paid-social_story-a')
  for (const destination of ['http://example.com','https://user:secret@example.com','https://example.com/?token=secret','https://example.com/#secret','https://example.com/users/42','https://example.com/person%40mail.com','https://127.0.0.1/']) assert.throws(() => parseCampaignLink({...input,destination}))
  for (const change of [{source:'Instagram'},{owner:'person@example.com'},{content:'09123456789'},{campaignId:'winter-20261128'},{campaignId:'123456'},{campaignId:'12345-67890'},{medium:'paid-123456'},{campaignDate:'2026-02-30'},{extra:true}]) assert.throws(() => parseCampaignLink({...input,...change}))
  assert.throws(() => validateCampaignLinkState({version:0,links:[],secret:'no'}))
})
test('public landing filters survive while all previous UTMs are replaced, personal and unknown parameters rejected', () => {
  const url = new URL(campaignLinkUrl({...input,destination:'https://example.com/products?category=cat&categoryIds=2,3&brandIds=5&page=2&sort=price-asc&priceFrom=0&priceTo=5000&utm_source=old&utm_id=old&utm_term=old&UTM_CONTENT=old'}))
  assert.equal(url.searchParams.get('category'),'cat')
  assert.equal(url.searchParams.get('categoryIds'),'2,3')
  assert.equal(url.searchParams.get('utm_source'),input.source)
  assert.equal(url.searchParams.get('utm_id'),input.campaignId)
  assert.equal(url.searchParams.has('utm_term'),false)
  assert.equal(url.searchParams.has('UTM_CONTENT'),false)
  for (const query of ['q=person%40example.com','email=person','token=secret','search=cat','page=0','page=10000','category=person%40example.com','category=09123456789','category=cat&category=dog','productId=secret-token','categoryIds=1,2,3,4,5,6']) assert.throws(() => parseCampaignLink({...input,destination:`https://example.com/products?${query}`}))
  for (const value of ['0001-01-01','9999-12-31']) assert.throws(()=>campaignDate(value))
  assert.equal(campaignDate('0001-01-02'),'0001-01-02')
  assert.equal(campaignDate('9999-12-30'),'9999-12-30')
})
async function fixture(action) {
  const folder = await mkdtemp(join(tmpdir(),'campaign-links-')); let project = 'pastil'
  const previous = { config:globalThis.useRuntimeConfig,error:globalThis.createError,fetch:globalThis.$fetch }
  globalThis.useRuntimeConfig = () => ({projectId:project,readKey:'test-only',apiBase:'https://analytics.example',reportsFile:join(folder,'reports.json'),dashboardsFile:join(folder,'dashboards.json'),sqlQueriesFile:join(folder,'queries.json')})
  globalThis.createError = options => Object.assign(new Error(options.statusMessage),options)
  try { await action({project:value => { project = value }}) }
  finally { globalThis.useRuntimeConfig=previous.config; globalThis.createError=previous.error; globalThis.$fetch=previous.fetch; await rm(folder,{recursive:true,force:true}) }
}
test('library persists by project, rejects stale writes and duplicate attribution, permits same campaign ID with different content', () => fixture(async ({project}) => {
  const state = await changeCampaignLinks({}, {action:'create',expectedVersion:0,input})
  assert.equal((await readCampaignLinks({})).links[0].id,state.links[0].id)
  await assert.rejects(() => changeCampaignLinks({}, {action:'remove',id:state.links[0].id,expectedVersion:0}),{statusCode:409})
  await assert.rejects(() => changeCampaignLinks({}, {action:'create',expectedVersion:1,input:{...input,destination:'https://example.com/other'}}),{statusCode:409,statusMessage:'campaign_duplicate'})
  const next = await changeCampaignLinks({}, {action:'create',expectedVersion:1,input:{...input,content:'story-b'}})
  assert.equal(next.links.length,2)
  project('other'); assert.deepEqual(await readCampaignLinks({}),{version:0,links:[]})
  project('pastil'); assert.equal((await readCampaignLinks({})).links.length,2)
}))
test('session counts match exact tuple, unavailable and truncated sources never fabricate zero', () => fixture(async () => {
  let state = await changeCampaignLinks({}, {action:'create',expectedVersion:0,input})
  state = await changeCampaignLinks({}, {action:'create',expectedVersion:state.version,input:{...input,content:'story-b'}})
  const response = {from:'2026-11-01',to:'2026-11-28',generatedAt:'2026-11-28T09:00:00Z',truncated:false,links:[{campaignId:input.campaignId,source:input.source,medium:input.medium,campaign:input.campaign,content:input.content,sessions:7}]}
  globalThis.$fetch = async (url,options) => { assert.equal(url,'https://analytics.example/v1/analytics/marketing/campaign-links'); assert.deepEqual(options.query,{from:response.from,to:response.to}); assert.equal(options.query.destination,undefined); return response }
  const query={from:response.from,to:response.to}
  await assert.rejects(()=>readCampaignLinkSessions({},{from:'0001-01-01',to:'0001-01-02'}),{statusCode:400})
  await assert.rejects(()=>readCampaignLinkSessions({},{from:'9999-12-30',to:'9999-12-31'}),{statusCode:400})
  let result=await readCampaignLinkSessions({},query)
  assert.deepEqual(result.links.map(row=>row.sessions),[7,0])
  assert.ok(result.links.every(row=>Object.keys(row).sort().join(',')==='id,sessions'))
  response.truncated=true; result=await readCampaignLinkSessions({},query)
  assert.deepEqual(result.links.map(row=>row.sessions),[null,null])
  globalThis.$fetch=async()=>{throw Error('private upstream failure')}
  await assert.rejects(()=>readCampaignLinkSessions({},query),{statusCode:503,statusMessage:'campaign_sessions_unavailable'})
  globalThis.$fetch=async()=>({...response,links:[{...response.links[0],sessions:-1}]})
  await assert.rejects(()=>readCampaignLinkSessions({},query),{statusCode:502})
}))
