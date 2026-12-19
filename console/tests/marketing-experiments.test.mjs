import assert from 'node:assert/strict'
import {test} from 'node:test'
import {buildMarketingExperimentReport} from '../shared/marketing/experiments.ts'

const definition={experiment:'checkout',name:'Checkout',revision:2,publishedAt:'2026-01-01T00:00:00Z',endsAt:null,windowHours:24,variants:['a','b']}
const session=(id,userKey=null,anonymousId=id)=>({id,userKey,anonymousId})
const exposure=(id,sessionId,variant='a',revision=2,occurredAt='2026-01-02T08:00:00Z')=>({id,sessionId,name:'experiment_exposure',experiment:'checkout',variant,revision,occurredAt})
const conversion=(overrides={})=>({id:'order1',paymentId:'payment1',type:'purchase',sessionId:'s1',userKey:null,paidAt:'2026-01-02T09:00:00Z',netRevenue:100,refund:10,...overrides})
const facts=(overrides={})=>({from:'2025-12-01',to:'2026-01-31',generatedAt:'2026-02-01T00:00:00Z',sources:['sessions','events','commerce'].map(id=>({id,available:true})),sessions:[session('s1')],events:[exposure('e1','s1')],truncated:false,...overrides})

test('repeated same-variant exposures and retry payments credit money once',()=>{
 const c=conversion(),f=facts({events:[exposure('e1','s1'),exposure('e1','s1'),exposure('e2','s1')]})
 const result=buildMarketingExperimentReport(f,[c,{...c,id:'retry'}],[definition])
 assert.equal(result.status,'descriptive');assert.equal(result.coverage.matchedConversions,1)
 assert.equal(result.rows.find(r=>r.variant==='a').paidConversions,1)
 assert.equal(result.rows.find(r=>r.variant==='a').netRevenue,100)
 assert.equal(result.rows.find(r=>r.variant==='a').refunds,10)
})
test('full-consent user links can join another session; anonymous identity cannot create a payment session',()=>{
 const c=conversion({sessionId:null,userKey:'u1'})
 assert.equal(buildMarketingExperimentReport(facts({sessions:[session('s1','u1')]}),[c],[definition]).coverage.matchedConversions,1)
 const anonymous=conversion({sessionId:null,anonymousId:'anon'})
 assert.equal(buildMarketingExperimentReport(facts({sessions:[session('s1',null,'anon')]}),[anonymous],[definition]).coverage.unmatchedConversions,1)
})
test('cross-session conflicting variants contaminate the outcome instead of double credit',()=>{
 const f=facts({sessions:[session('s1','u1'),session('s2','u1')],events:[exposure('e1','s1','a'),exposure('e2','s2','b')]})
 const result=buildMarketingExperimentReport(f,[conversion({userKey:'u1'})],[definition])
 assert.equal(result.coverage.ambiguousConversions,1);assert.equal(result.coverage.matchedConversions,0)
 assert.ok(result.rows.every(row=>row.paidConversions===0&&row.netRevenue===0))
})
test('overlapping revisions are ambiguous; expired and future exposures never earn credit',()=>{
 const next={...definition,revision:3,publishedAt:'2026-01-02T07:00:00Z'}
 const ambiguous=facts({events:[exposure('e1','s1','a',2),exposure('e2','s1','b',3)]})
 assert.equal(buildMarketingExperimentReport(ambiguous,[conversion()],[definition,next]).coverage.ambiguousConversions,1)
 const f=facts({events:[exposure('old','s1','a',2,'2025-12-30T08:00:00Z'),exposure('future','s1','a',2,'2026-01-02T10:00:00Z')]})
 const result=buildMarketingExperimentReport(f,[conversion()],[definition])
 assert.equal(result.coverage.matchedConversions,0);assert.equal(result.coverage.invalidExposures,1)
})
test('unvalidated labels and snapshot revisions cannot create output groups',()=>{
 const result=buildMarketingExperimentReport(facts({events:[exposure('bad','s1','not-published'),exposure('missing','s1','a',999)]}),[conversion()],[definition])
 assert.equal(result.coverage.invalidExposures,2);assert.equal(result.rows.length,2)
 assert.equal(result.coverage.unmatchedConversions,1)
})
test('missing amounts and incomplete sources withhold monetary totals',()=>{
 assert.equal(buildMarketingExperimentReport(facts(),[conversion({netRevenue:null})],[definition]).rows[0].netRevenue,null)
 const result=buildMarketingExperimentReport(facts({truncated:true}),[conversion()],[definition])
 assert.ok(result.rows.every(row=>row.netRevenue===null&&row.refunds===null))
 assert.ok(result.warnings.some(value=>value.includes('partial')))
})
test('a repeated same-identity exposure does not reopen an expired outcome window',()=>{
 const f=facts({sessions:[session('s1','u1'),session('s2','u1')],events:[exposure('first','s1','a',2,'2026-01-01T08:00:00Z'),exposure('repeat','s2','a',2,'2026-01-02T08:00:00Z')]})
 const result=buildMarketingExperimentReport(f,[conversion({sessionId:'s2',userKey:'u1'})],[definition])
 assert.equal(result.coverage.matchedConversions,0);assert.equal(result.coverage.unmatchedConversions,1)
})
test('contradictory explicit session/user identity excludes a payment',()=>{
 const result=buildMarketingExperimentReport(facts({sessions:[session('s1','other-user')]}),[conversion({userKey:'paying-user'})],[definition])
 assert.equal(result.coverage.ambiguousConversions,1);assert.equal(result.rows[0].paidConversions,0)
})
test('missing retained revision rejects credit against an overlapping known revision',()=>{
 const result=buildMarketingExperimentReport(facts({events:[exposure('valid','s1'),exposure('unknown','s1','b',999)]}),[conversion()],[definition])
 assert.equal(result.coverage.invalidExposures,1);assert.equal(result.coverage.ambiguousConversions,1)
 assert.equal(result.rows[0].paidConversions,0)
})
