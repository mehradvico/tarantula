import assert from 'node:assert/strict'
import {test} from 'node:test'
import {startAlertScheduler} from '../server/utils/alertScheduler.ts'
test('scheduler never overlaps, swallows source failures, aborts and removes its timer on close',async()=>{
 let count=0,release,observedSignal
 const scheduler=startAlertScheduler(signal=>{count++;observedSignal=signal;return new Promise(resolve=>{release=resolve;signal.addEventListener('abort',resolve,{once:true})})},60000)
 scheduler.tick();scheduler.tick();await Promise.resolve();assert.equal(count,1)
 release();await new Promise(resolve=>setImmediate(resolve));scheduler.tick();await Promise.resolve();assert.equal(count,2)
 await scheduler.close();assert.equal(observedSignal.aborted,true);scheduler.tick();await Promise.resolve();assert.equal(count,2)
 const failing=startAlertScheduler(async()=>{throw Error('not available')},60000);failing.tick();await new Promise(resolve=>setImmediate(resolve));await failing.close()
})
