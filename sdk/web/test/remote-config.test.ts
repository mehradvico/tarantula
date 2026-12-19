
import {describe,it,expect,vi} from 'vitest';
import {RemoteConfigClient} from '../src/remote-config';
import {memoryStore} from '../src/store';
import {TarantulaClient} from '../src/client';
import type {Consent} from '../src/types';
const snapshot={schemaVersion:1,projectId:'pastil',version:1,publishedAt:'2026-11-22T00:00:00Z',flags:[{key:'enabled',value:true,enabled:true,rollout:100,salt:'stable_salt',conditions:{countries:[],languages:[],appVersions:[]}}]};
function setup(initial:Consent='analytics'){
 let now=1700000000000,consent=initial,calls=0;const store=memoryStore(),writes:string[]=[];
 const baseSet=store.set;store.set=(key,value)=>{writes.push(key);baseSet(key,value)};
 const request:typeof fetch=async()=>{calls++;return new Response(JSON.stringify(snapshot),{status:200})};
 const deps={endpoint:'https://t.example',key:'public-key',store,now:()=>now,getConsent:()=>consent,subject:()=>consent==='analytics'||consent==='full'?'subject':undefined,fetch:request};
 return {deps,writes,store,advance:(value:number)=>{now+=value},setConsent:(value:Consent)=>{consent=value},calls:()=>calls};
}
describe('Remote Config privacy and availability',()=>{
 it('does not fetch or store without consent; anonymous has no persistent cache',async()=>{
  const state=setup('none'),client=new RemoteConfigClient(state.deps);expect(await client.fetch()).toBe(false);expect(client.value('enabled',false)).toBe(false);expect(state.calls()).toBe(0);expect(state.writes).toHaveLength(0);
  state.setConsent('anonymous');expect(await client.fetch()).toBe(true);expect(state.writes).toHaveLength(0);expect(client.value('enabled',false)).toBe(true);
 });
 it('loads a validated offline cache, preserves it on failure and expires after24h',async()=>{
  const state=setup(),client=new RemoteConfigClient(state.deps);expect(await client.fetch()).toBe(true);expect(client.value('enabled',false)).toBe(true);
  const offline=new RemoteConfigClient({...state.deps,fetch:async()=>{throw Error('offline')}});expect(offline.value('enabled',false)).toBe(true);expect(await offline.fetch()).toBe(false);expect(offline.value('enabled',false)).toBe(true);
  state.advance(86400001);expect(offline.value('enabled',false)).toBe(false);
 });
 it('deduplicates fetches, throttles retries and never restores a cleared cache from a late response',async()=>{
  const state=setup();let resolve:((value:Response)=>void)|undefined,calls=0;
  const client=new RemoteConfigClient({...state.deps,fetch:async()=>{calls++;return new Promise<Response>(done=>{resolve=done})}});
  const first=client.fetch(),second=client.fetch();expect(first).toBe(second);expect(calls).toBe(1);
  state.setConsent('none');client.clear();resolve!(new Response(JSON.stringify(snapshot)));expect(await first).toBe(false);expect(state.writes).toHaveLength(0);expect(client.value('enabled',false)).toBe(false);
  const fresh=setup(),next=new RemoteConfigClient(fresh.deps);expect(await next.fetch()).toBe(true);expect(await next.fetch()).toBe(false);expect(fresh.calls()).toBe(1);
 });
 it('bounds network time and discards malformed responses without replacing valid values',async()=>{
  vi.useFakeTimers();
  try{
   const state=setup(),client=new RemoteConfigClient({...state.deps,fetch:async(_input,options)=>new Promise((_resolve,reject)=>options!.signal!.addEventListener('abort',()=>reject(Error('timeout')),{once:true}))});
   const pending=client.fetch();await vi.advanceTimersByTimeAsync(5001);expect(await pending).toBe(false);
  }finally{vi.useRealTimers()}
  const state=setup(),client=new RemoteConfigClient({...state.deps,fetch:async()=>new Response('{"flags":[]}')});expect(await client.fetch()).toBe(false);expect(state.writes).toHaveLength(0);
 });
 it('uses a persistent anonymous assignment subject only with analytics/full consent and resets it',()=>{
  const state=setup(),client=new TarantulaClient({store:state.store,now:state.deps.now,sender:async()=>true,initialConsent:'none'});
  expect(client.assignmentSubject()).toBeUndefined();expect(state.store.get('tk_anon')).toBeNull();client.setConsent('analytics');const first=client.assignmentSubject();expect(first).toMatch(/^a_/);expect(client.assignmentSubject()).toBe(first);
  client.reset();expect(client.assignmentSubject()).not.toBe(first);client.setConsent('anonymous');expect(client.assignmentSubject()).toBeUndefined();client.setConsent('none');expect(state.store.get('tk_anon')).toBeNull();
 });
});

it('cancels oversized or refused response bodies instead of leaving network work alive',async()=>{
 const responses:ResponseInit[]=[{status:200,headers:{'content-length':'999999999'}},{status:503,headers:{}}];
 for(const options of responses){
  const state=setup();let cancelled=0;
  const body=new ReadableStream<Uint8Array>({cancel(){cancelled++}}),client=new RemoteConfigClient({...state.deps,fetch:async()=>new Response(body,options)});
  expect(await client.fetch()).toBe(false);expect(cancelled).toBe(1);
 }
});
it('recovers after a backwards wall-clock adjustment instead of throttling until the clock catches up',async()=>{
 const state=setup(),client=new RemoteConfigClient(state.deps);expect(await client.fetch()).toBe(true);state.advance(-120000);expect(await client.fetch()).toBe(true);expect(state.calls()).toBe(2);
});
