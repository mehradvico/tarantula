import {evaluateFlag,parsePublishedConfig,type ConfigContext,type ConfigValue,type ConfigResult,type PublishedConfig} from '../../../console/shared/growth/config';
import type {Clock,Consent,KeyValueStore} from './types';
export type {ConfigContext,ConfigValue,ConfigResult};
export interface RemoteConfigDeps {endpoint:string;key:string;store:KeyValueStore;now:Clock;getConsent:()=>Consent;subject:()=>string|undefined;fetch?:typeof fetch;context?:ConfigContext}
interface Cached {snapshot:PublishedConfig;fetchedAt:number}
const DAY=86400000;
async function boundedText(response:Response):Promise<string>{
 if(Number(response.headers.get('content-length'))>262144)throw Error('config_too_large');
 if(!response.body){const text=await response.text();if(new TextEncoder().encode(text).byteLength>262144)throw Error('config_too_large');return text}
 const reader=response.body.getReader(),parts:Uint8Array[]= [];let length=0;
 try{while(true){const chunk=await reader.read();if(chunk.done)break;length+=chunk.value.byteLength;if(length>262144){await reader.cancel();throw Error('config_too_large')}parts.push(chunk.value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(length);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length}return new TextDecoder().decode(bytes);
}
/** Nonsecret experience configuration. Values must never authorize a server operation. */
export class RemoteConfigClient {
 private cached:Cached|undefined;
 private pending:Promise<boolean>|undefined;
 private controller:AbortController|undefined;
 private lastAttempt=Number.NEGATIVE_INFINITY;
 private generation=0;
 private readonly url:string|undefined;
 private readonly storageKey:string;
 constructor(private readonly deps:RemoteConfigDeps){
  let url:URL|undefined;try{url=new URL('/client/config',deps.endpoint);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!deps.key||deps.key.length>200)url=undefined;else url.searchParams.set('k',deps.key)}catch{url=undefined}
  this.url=url?.href;this.storageKey='tk_config:'+encodeURIComponent(deps.endpoint)+'|'+encodeURIComponent(deps.key);
  if(this.persistent()){
   try{const text=deps.store.get(this.storageKey);if(text&&text.length<=262144){const raw=JSON.parse(text),snapshot=parsePublishedConfig(raw?.snapshot);if(snapshot&&typeof raw.fetchedAt==='number'&&this.fresh(raw.fetchedAt))this.cached={snapshot,fetchedAt:raw.fetchedAt}}}catch{}
  }
 }
 private persistent(){return this.deps.getConsent()==='analytics'||this.deps.getConsent()==='full'}
 private fresh(at:number){const elapsed=this.deps.now()-at;return Number.isFinite(at)&&elapsed>=-60000&&elapsed<=DAY}
 fetch():Promise<boolean>{
  if(this.deps.getConsent()==='none'||!this.url)return Promise.resolve(false);
  if(this.pending)return this.pending;
  const elapsed=this.deps.now()-this.lastAttempt;if(elapsed>=0&&elapsed<60000)return Promise.resolve(false);
  this.lastAttempt=this.deps.now();const generation=this.generation;this.controller=new AbortController();
  this.pending=this.perform(this.controller,generation).finally(()=>{if(generation===this.generation)this.pending=undefined});return this.pending;
 }
 private async perform(controller:AbortController,generation:number):Promise<boolean>{
  const timer=setTimeout(()=>controller.abort(),5000);let response:Response|undefined;
  try{
   response=await (this.deps.fetch??globalThis.fetch)(this.url!,{method:'GET',credentials:'omit',signal:controller.signal,cache:'no-store',referrerPolicy:'no-referrer'});
   if(!response.ok)return false;
   const snapshot=parsePublishedConfig(JSON.parse(await boundedText(response)));
   if(!snapshot||controller.signal.aborted||generation!==this.generation||this.deps.getConsent()==='none')return false;
   this.cached={snapshot,fetchedAt:this.deps.now()};
   if(this.persistent())try{this.deps.store.set(this.storageKey,JSON.stringify(this.cached))}catch{}
   return true;
  }catch{return false}finally{controller.abort();try{await response?.body?.cancel()}catch{}clearTimeout(timer)}
 }
 value<T extends ConfigValue>(key:string,fallback:T,context:ConfigContext={}):ConfigResult<T>{
  if(this.deps.getConsent()==='none'||!this.cached||!this.fresh(this.cached.fetchedAt))return fallback as unknown as ConfigResult<T>;
  return evaluateFlag(this.cached.snapshot,key,fallback,{...this.deps.context,...context},this.persistent()?this.deps.subject():undefined);
 }
 clear():void{this.generation++;this.controller?.abort();this.controller=undefined;this.pending=undefined;this.cached=undefined;this.lastAttempt=Number.NEGATIVE_INFINITY;try{this.deps.store.remove(this.storageKey)}catch{}}
 shutdown():void{this.clear()}
}
