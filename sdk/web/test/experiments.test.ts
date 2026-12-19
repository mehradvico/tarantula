import {describe,it,expect,vi} from 'vitest';
import {ExperimentClient} from '../src/experiments';
import {TarantulaClient} from '../src/client';
import {memoryStore} from '../src/store';
import type {Consent,WireEvent} from '../src/types';
const snapshot=(version=1)=>({schemaVersion:1,projectId:'pastil',version,publishedAt:'2026-11-22T00:00:00Z',experiments:[{key:'checkout',name:'Checkout',enabled:true,salt:'stable_salt',goal:'checkout:complete',conditions:{countries:[],languages:[],appVersions:[]},variants:[{key:'control',weight:50},{key:'variant',weight:50}]}]});
describe('explicit consent-gated experiment assignments',()=>{
 it('does not fetch or assign without analytics consent and assignment alone sends nothing',async()=>{
  let consent:Consent='none';const fetcher=vi.fn(async()=>new Response(JSON.stringify(snapshot()))),track=vi.fn(),store=memoryStore(),sdk=new ExperimentClient({endpoint:'https://example.test',key:'write',store,now:()=>100000,consent:()=>consent,subject:()=> 'anonymous-subject',session:()=> 'session',track,fetch:fetcher});
  expect(await sdk.fetch()).toBe(false);expect(fetcher).not.toHaveBeenCalled();expect(sdk.assignment('checkout')).toBeNull();consent='anonymous';expect(await sdk.fetch()).toBe(false);consent='analytics';expect(await sdk.fetch()).toBe(true);expect(sdk.assignment('checkout')).toEqual(sdk.assignment('checkout'));expect(track).not.toHaveBeenCalled();sdk.shutdown();
 });
 it('deduplicates exposures over reload and refuses a rendered assignment from an older publication',async()=>{
  let now=100000,version=1;const store=memoryStore(),track=vi.fn(),deps={endpoint:'https://example.test',key:'write',store,now:()=>now,consent:()=> 'analytics' as Consent,subject:()=> 'subject',session:()=> 'session1',track,fetch:async()=>new Response(JSON.stringify(snapshot(version)))};
  const sdk=new ExperimentClient(deps);await sdk.fetch();const assignment=sdk.assignment('checkout')!;expect(sdk.expose(assignment)).toBe(true);expect(sdk.expose(assignment)).toBe(false);const reload=new ExperimentClient(deps);expect(reload.expose(assignment)).toBe(false);version=2;now+=60001;await sdk.fetch();expect(sdk.expose(assignment)).toBe(false);expect(sdk.expose(sdk.assignment('checkout')!)).toBe(true);expect(track).toHaveBeenCalledTimes(2);sdk.clear();expect(sdk.assignment('checkout')).toBeNull();
 });
 it('does not revive a cache after withdrawal while a fetch is in flight',async()=>{
  let consent:Consent='analytics',finish!:(response:Response)=>void;const store=memoryStore(),fetcher=vi.fn(()=>new Promise<Response>(resolve=>{finish=resolve})),sdk=new ExperimentClient({endpoint:'https://example.test',key:'write',store,now:()=>100000,consent:()=>consent,subject:()=> 'subject',session:()=> 'session',track:vi.fn(),fetch:fetcher});const pending=sdk.fetch();consent='none';sdk.clear();finish(new Response(JSON.stringify(snapshot())));expect(await pending).toBe(false);consent='analytics';expect(sdk.assignment('checkout')).toBeNull();
 });
 it('exposure events contain no personal IDs, page address or extra arbitrary properties even under full consent',async()=>{
  const sent:WireEvent[]=[];const core=new TarantulaClient({store:memoryStore(),now:()=>100000,initialConsent:'full',page:()=>({url:'https://example.test/private',referrer:'https://private.test'}),sender:async batch=>{sent.push(...batch);return true}});core.identify('personal-user','personal-vendor');core.track('experiment_exposure',{experiment:'checkout',revision:1,variant:'control',email:'private@example.test'});await core.flush();expect(sent).toHaveLength(1);expect(sent[0]).not.toHaveProperty('userId');expect(sent[0]).not.toHaveProperty('vendorId');expect(sent[0]).not.toHaveProperty('url');expect(sent[0]!.properties).toEqual({experiment:'checkout',revision:1,variant:'control'});
 });
});
