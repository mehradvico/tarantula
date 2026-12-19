import assert from 'node:assert/strict'
import {test} from 'node:test'
import {nextSubscriptionAt} from '../shared/bi/subscriptionTime.ts'
import {validBiWorkspace} from '../shared/bi/workspace.ts'
import {emptyBiWorkspace} from '../shared/bi/types.ts'
test('Tehran whole local hours retain their half-hour UTC offset including date rollover',()=>{
 const clock={hour:8,frequency:'daily',timeZone:'Asia/Tehran'}
 assert.equal(nextSubscriptionAt(clock,new Date('2026-11-25T04:29:59Z')),'2026-11-25T04:30:00.000Z')
 assert.equal(nextSubscriptionAt(clock,new Date('2026-11-25T04:30:00Z')),'2026-11-26T04:30:00.000Z')
 assert.equal(nextSubscriptionAt({...clock,hour:0},new Date('2026-12-31T20:29:59Z')),'2026-12-31T20:30:00.000Z')
 assert.equal(nextSubscriptionAt({...clock,hour:0},new Date('2026-12-31T20:30:00Z')),'2027-01-01T20:30:00.000Z')
 assert.equal(nextSubscriptionAt({...clock,frequency:'weekly'},new Date('2026-11-25T05:00:00Z'),true),'2026-12-02T04:30:00.000Z')
})
test('legacy subscriptions remain UTC and timezone input fails closed',()=>{
 const legacy={hour:8,frequency:'daily'}
 assert.equal(nextSubscriptionAt(legacy,new Date('2026-11-25T07:59:00Z')),'2026-11-25T08:00:00.000Z')
 assert.equal(nextSubscriptionAt(legacy,new Date('2026-11-25T09:00:00Z'),true),'2026-11-26T08:00:00.000Z')
 assert.equal(nextSubscriptionAt({...legacy,timeZone:'UTC'},new Date('2026-11-25T07:59:00Z')),nextSubscriptionAt(legacy,new Date('2026-11-25T07:59:00Z')))
 for(const change of [{hour:24},{hour:-1},{hour:8.5},{timeZone:'Asia/Other'},{frequency:'hourly'}])assert.throws(()=>nextSubscriptionAt({...legacy,...change}))
 const state=emptyBiWorkspace(),subscription={id:'subscription',kind:'report',contentId:'report',owner:0,hour:8,frequency:'daily',enabled:false,nextAt:'2026-11-26T08:00:00Z'}
 state.subscriptions=[subscription];assert.equal(validBiWorkspace(state),true)
 state.subscriptions=[{...subscription,timeZone:'Asia/Tehran'}];assert.equal(validBiWorkspace(state),true)
 state.subscriptions=[{...subscription,timeZone:'not-a-zone'}];assert.equal(validBiWorkspace(state),false)
})
