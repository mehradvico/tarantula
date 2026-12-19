import assert from 'node:assert/strict'
import {test} from 'node:test'
import {buildMarketingReport} from '../shared/marketing/analytics.ts'
import {parseMarketingFacts} from '../shared/marketing/validation.ts'
const filters={from:'2026-01-01',to:'2026-01-31',groupBy:'day',compare:'none',attribution:'last_non_direct'}
const conversion={id:'order-1',type:'purchase',paymentId:'17',paidAt:'2026-01-02T09:00:00Z',userKey:null,sessionId:'checkout-session',anonymousId:null,source:'search',medium:null,campaign:null,content:null,term:null,landingPage:null,device:null,city:null,vendorKind:null,vendorId:null,productId:null,serviceId:null,status:'paid',completedAt:null,cancelledAt:null,firstPaidAt:null,gross:null,discount:null,refund:null,netRevenue:null,directCost:null,deliveryCost:null,paymentCost:null,vendorShare:null,contribution:null}
const event={id:'event-1',name:'purchase',sessionId:'checkout-session',paymentId:'17',occurredAt:'2026-01-02T09:00:01Z',vendorId:null,productId:null,serviceId:null}
const facts=(events)=>({from:'2025-12-01',to:'2026-01-31',timeZone:'Asia/Tehran',currency:'IRT',generatedAt:'2026-02-01T00:00:00Z',sources:['commerce','sessions','events'].map(id=>({id,available:true,lastUpdatedAt:null,error:null})),conversions:[conversion],sessions:[],events,truncated:false})
test('exact reconciliation needs the same payment ID, conversion kind and captured checkout session',()=>{
 assert.equal(buildMarketingReport(facts([event]),[],filters).quality.missingPurchaseEvents,0)
 for(const changed of [{paymentId:null},{paymentId:'18'},{name:'booking_paid'},{sessionId:'return-session'}])assert.equal(buildMarketingReport(facts([{...event,...changed}]),[],filters).quality.missingPurchaseEvents,1)
 assert.equal(buildMarketingReport({...facts([event]),conversions:[{...conversion,sessionId:null}]},[],filters).quality.missingPurchaseEvents,1)
 const multiple={...facts([event]),conversions:[conversion,{...conversion,id:'order-2',paymentId:'18'}]}
 assert.equal(buildMarketingReport(multiple,[],filters).quality.missingPurchaseEvents,1)
 assert.equal(buildMarketingReport(facts([event,event]),[],filters).overview.purchases,1)
})
test('event payment IDs are optional for legacy facts but canonical when present',()=>{
 assert.equal(parseMarketingFacts(facts([{...event,paymentId:undefined}])).events[0].paymentId,null)
 assert.equal(parseMarketingFacts(facts([event])).events[0].paymentId,'17')
 for(const paymentId of [17,'01','0','9223372036854775808','person@example.com'])assert.throws(()=>parseMarketingFacts(facts([{...event,paymentId}])))
})
