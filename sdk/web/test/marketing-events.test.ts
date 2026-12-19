import {describe,it,expect} from 'vitest'
import {TarantulaClient} from '../src/client'
import {memoryStore} from '../src/store'
import {campaignProperties} from '../src/campaign'
import type {WireEvent} from '../src/types'
describe('marketing event identities',()=>{
 it('keeps one identity across a network retry, with a different identity for a new event',async()=>{
  const batches:WireEvent[][]=[];let attempts=0
  const client=new TarantulaClient({store:memoryStore(),now:()=>1700000000000,initialConsent:'analytics',sender:async batch=>{batches.push(structuredClone(batch));return ++attempts>1}})
  client.track('view_item');await client.flush();await client.flush();client.track('view_item');await client.flush()
  expect(batches[0]?.[0]?.eventId).toMatch(/^e_[0-9a-f]{32}$/)
  expect(batches[1]?.[0]?.eventId).toBe(batches[0]?.[0]?.eventId)
  expect(batches[2]?.[0]?.eventId).not.toBe(batches[0]?.[0]?.eventId)
 })
 it('captures public utm_id and drops contact-like IDs',()=>{
  expect(campaignProperties('https://example.test/?utm_source=telegram&utm_id=fall-card')?.utm_id).toBe('fall-card')
  expect(campaignProperties('https://example.test/?utm_source=telegram&utm_id=09121234567')?.utm_id).toBeUndefined()
 })
 it('extracts only approved UTM fields and drops personal or oversized values',()=>{
  expect(campaignProperties('https://example.test/?utm_source=telegram&utm_medium=paid&utm_campaign=fall&utm_content=card&utm_term=pet&token=secret')).toEqual({utm_source:'telegram',utm_medium:'paid',utm_campaign:'fall',utm_content:'card',utm_term:'pet'})
  expect(campaignProperties('https://example.test/?utm_source=09121234567')).toBeNull()
  expect(campaignProperties('https://example.test/?utm_source=mail&utm_content=a%40example.com')).toEqual({utm_source:'mail',utm_medium:'',utm_campaign:'',utm_content:'',utm_term:''})
 })
})
