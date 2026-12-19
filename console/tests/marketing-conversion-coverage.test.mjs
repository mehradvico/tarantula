import assert from 'node:assert/strict'
import {test} from 'node:test'
import {buildMarketingReport} from '../shared/marketing/analytics.ts'
const filters={from:'2026-01-01',to:'2026-04-30',groupBy:'day',compare:'none',attribution:'last_non_direct'}
const session={id:'s',anonymousId:'a',userKey:'u',startedAt:'2026-01-02T08:00:00Z',source:'search',medium:'cpc',campaign:null,content:null,term:null,landingPage:'/',device:'mobile',city:null}
const conversion={id:'o',type:'purchase',paymentId:'1',paidAt:'2026-01-02T09:00:00Z',sessionId:'s',anonymousId:'a',userKey:'u',source:null,campaign:null,medium:null,content:null,term:null,device:null,city:null,vendorId:null,vendorKind:null,firstPaidAt:null,firstObservedPaidAt:'2026-01-02T09:00:00Z',netRevenue:100,refund:0,contribution:null}
const facts=(extra={})=>({from:'2025-12-01',to:'2026-04-30',generatedAt:'2026-05-01T00:00:00Z',timeZone:'Asia/Tehran',currency:'IRT',truncated:false,sources:['commerce','sessions','events'].map(id=>({id,available:true,error:null,lastUpdatedAt:null})),sessions:[session],conversions:[conversion],events:[],...extra})
const event=(id,name,extra={})=>({id,name,sessionId:'s',occurredAt:'2026-01-02T08:30:00Z',page:'/store/products/:id',device:'mobile',...extra})
test('attribution reasons distinguish missing campaigns, missing identity and unavailable sessions',()=>{
 const report=buildMarketingReport(facts(),[],filters)
 assert.equal(report.details.conversions[0].campaignMappingReason,'campaign_missing');assert.equal(report.details.conversions[0].unattributedReason,null)
 const unknown=buildMarketingReport(facts({sessions:[],conversions:[{...conversion,sessionId:null,anonymousId:null,userKey:null}]}),[],filters)
 assert.equal(unknown.details.conversions[0].unattributedReason,'no_identity_link')
 const unavailable=buildMarketingReport(facts({sessions:[],sources:[{id:'commerce',available:true}]}),[],filters)
 assert.equal(unavailable.details.conversions[0].unattributedReason,'sessions_unavailable')
})
test('page/device coverage deduplicates retries and never maps diagnostics to a fabricated page',()=>{
 const ev=event('v','$pageview'),add=event('a','add_to_cart')
 const report=buildMarketingReport(facts({events:[ev,ev,add,event('f','checkout_failed'),event('e','$error',{page:null,device:'unknown'})]}),[],filters)
 assert.equal(report.quality.failureEvents,2)
 const page=report.quality.trackingCoverage.find(r=>r.page==='/store/products/:id');assert.equal(page.pageViews,1);assert.equal(page.coverageRate,1);assert.equal(page.failures,1)
 assert.equal(report.quality.trackingCoverage.find(r=>r.page==='(unknown)').coverageRate,null)
})
test('observed cohorts remain separate from new customer certification and immature horizons stay unknown',()=>{
 const report=buildMarketingReport(facts(),[],{...filters,to:'2026-01-31'})
 assert.equal(report.overview.newCustomers,null);assert.equal(report.cohorts[0].basis,'first_observed_payment');assert.equal(report.cohorts[0].eligibleCustomers,0);assert.equal(report.cohorts[0].repeatCustomers,null);assert.equal(report.cohorts[0].netLtv,null)
 const mature=buildMarketingReport(facts(),[],filters);assert.equal(mature.cohorts[0].eligibleCustomers,1);assert.equal(mature.cohorts[0].netLtv,100)
 const partial=buildMarketingReport(facts({truncated:true}),[],filters);assert.equal(partial.cohorts[0].repeatCustomers,null);assert.equal(partial.cohorts[0].netLtv,null)
})
test('verified conversion dedup remains payment/type based, not browser event volume',()=>{
 const report=buildMarketingReport(facts({conversions:[conversion,{...conversion,id:'duplicate'}],events:[event('p1','purchase'),event('p2','purchase')]}),[],filters)
 assert.equal(report.overview.purchases,1)
})

test('stage failures require an explicit stage name; absent evidence and generic errors stay unknown',()=>{
 const report=buildMarketingReport(facts({events:[event('cf','checkout_failed'),event('err','$error'),event('bf','booking_payment_failed')]}),[],filters)
 assert.equal(report.funnels.purchase.find(r=>r.name==='begin_checkout').failureCount,1)
 assert.equal(report.funnels.purchase.find(r=>r.name==='view_item').failureCount,null)
 assert.equal(report.funnels.booking.find(r=>r.name==='booking_payment_started').failureCount,1)
 assert.equal(report.quality.unclassifiedFailures,1)
})
