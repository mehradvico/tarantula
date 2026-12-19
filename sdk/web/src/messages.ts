import {parseMessageSnapshot,eligibleMessage,type InAppMessage} from '../../../console/shared/growth/messages';
import type {ConfigContext} from '../../../console/shared/growth/config';
import type {Clock,Consent,KeyValueStore} from './types';
import {GrowthSnapshot} from './growth-fetch';
import {messageRenderer,type MessageRenderer} from './message-renderer';
interface Cap{count:number;at:number;session:string;sessionCount:number}
interface Deps{endpoint:string;key:string;store:KeyValueStore;now:Clock;consent:()=>Consent;subject:()=>string|undefined;session:()=>string|undefined;track:(name:string,properties:Record<string,unknown>)=>void;context?:ConfigContext;fetch?:typeof fetch;render?:MessageRenderer;navigate?:(href:string)=>void}
export class InAppClient{
 private snapshot:GrowthSnapshot<NonNullable<ReturnType<typeof parseMessageSnapshot>>>;private caps:Record<string,Cap>=Object.create(null);private subjectId:string|undefined;private active:{key:string;shown:boolean;close:()=>void}|undefined;private epoch=0;private optedOut=false;private storage:string;
 constructor(private deps:Deps){this.snapshot=new GrowthSnapshot({...deps,path:'/client/messages',parse:parseMessageSnapshot,ttl:3600000});this.storage='tk_message_caps:'+encodeURIComponent(deps.endpoint+':'+deps.key);if(this.snapshot.allowed())try{this.optedOut=deps.store.get(this.storage+':optout')==='1'}catch{}}
 async fetch(){const version=this.snapshot.value()?.version;const ok=await this.snapshot.fetch();if(ok&&version!==this.snapshot.value()?.version)this.close();return ok}
 // A constant-size, consent-scoped current-session gate; no event history or identities leave the SDK.
 private behavior:{subject:string;session:string;viewed:boolean;cart:boolean}|undefined;
 private observeBehavior(event:string,subject:string,session:string){
  let state=this.behavior?.subject===subject&&this.behavior.session===session?this.behavior:{subject,session,viewed:false,cart:false};
  try{const text=this.deps.store.get(this.storage+':behavior');if(text&&text.length<=1024){const raw=JSON.parse(text);if(raw.subject===subject&&raw.session===session&&typeof raw.viewed==='boolean'&&typeof raw.cart==='boolean')state={subject,session,viewed:state.viewed||raw.viewed,cart:state.cart||raw.cart}}}catch{}
  if(event==='view_item')state.viewed=true;if(event==='add_to_cart')state.cart=true;this.behavior=state;
  try{this.deps.store.set(this.storage+':behavior',JSON.stringify(state))}catch{}
 }
 private audienceAllowed(message:InAppMessage,subject:string,session:string){if(!message.audience)return true;this.observeBehavior('',subject,session);return this.behavior?.viewed===true&&this.behavior.cart===false}
 private readCaps(subject:string){this.subjectId=subject;this.caps=Object.create(null);try{const text=this.deps.store.get(this.storage);if(text&&text.length<=20000){const old=JSON.parse(text);if(old.subject===subject&&old.caps&&typeof old.caps==='object'&&!Array.isArray(old.caps)&&Object.keys(old.caps).length<=50){for(const [key,value] of Object.entries(old.caps)){const cap=value as Cap;if(/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key)&&!['constructor','prototype','__proto__'].includes(key)&&cap&&Number.isInteger(cap.count)&&cap.count>=0&&cap.count<=20&&Number.isFinite(cap.at)&&typeof cap.session==='string'&&cap.session.length<=100&&Number.isInteger(cap.sessionCount)&&cap.sessionCount>=0&&cap.sessionCount<=5)this.caps[key]=cap}}}}catch{}}
 observe(event:string,context:ConfigContext={}):boolean{
  if(this.snapshot.allowed()){const subject=this.deps.subject(),session=this.deps.session();if(subject&&session){this.observeBehavior(event,subject,session);if(event==='add_to_cart'&&this.active&&this.snapshot.value()?.messages.find(row=>row.key===this.active!.key)?.audience)this.close()}}
  if(this.snapshot.allowed())try{this.optedOut=this.deps.store.get(this.storage+':optout')==='1'}catch{}
  if(this.active||this.optedOut||!this.snapshot.allowed()||event.startsWith('in_app_')||event==='experiment_exposure'||typeof document!=='undefined'&&document.hidden)return false;const snapshot=this.snapshot.value(),subject=this.deps.subject(),session=this.deps.session();if(!snapshot||!subject||!session)return false;this.readCaps(subject);const now=this.deps.now();const allowed=new Set(snapshot.messages.map(row=>row.key));for(const key of Object.keys(this.caps))if(!allowed.has(key))delete this.caps[key]
  const message=snapshot.messages.filter(row=>row.trigger===event&&this.audienceAllowed(row,subject,session)&&eligibleMessage(row,snapshot,subject,{...this.deps.context,...context},now)&&this.withinCap(row,session,now)).sort((a,b)=>b.priority-a.priority||a.key.localeCompare(b.key))[0];if(!message)return false
  const epoch=++this.epoch,active={key:message.key,shown:false,close:()=>{}};this.active=active
  const current=()=>this.active===active&&epoch===this.epoch&&this.snapshot.allowed()&&!this.respectsOptOut()&&this.snapshot.value()?.version===snapshot.version&&this.deps.subject()===subject&&this.deps.session()===session&&this.audienceAllowed(message,subject,session)
  const shown=()=>{if(!current()||active.shown)return;this.readCaps(subject);if(!this.withinCap(message,session,this.deps.now())){this.close();return}active.shown=true;const old=this.caps[message.key];this.caps[message.key]={count:(old?.count??0)+1,at:this.deps.now(),session,sessionCount:old?.session===session?old.sessionCount+1:1};try{this.deps.store.set(this.storage,JSON.stringify({subject,caps:this.caps}))}catch{}this.deps.track('in_app_impression',{message:message.key,revision:snapshot.version})}
  try{const cleanup=(this.deps.render??messageRenderer(this.deps.endpoint,this.deps.context?.language))(message,{shown,click:()=>{if(!current())return;shown();this.deps.track('in_app_click',{message:message.key,revision:snapshot.version});this.close();this.deps.navigate?.(message.href)},dismiss:()=>{if(current()&&active.shown)this.deps.track('in_app_dismiss',{message:message.key,revision:snapshot.version});this.close()},optOut:()=>this.optOut(true)});if(this.active===active)active.close=cleanup;else cleanup();return true}catch{this.close();return false}
 }
 private respectsOptOut(){if(this.snapshot.allowed())try{this.optedOut=this.deps.store.get(this.storage+':optout')==='1'}catch{}return this.optedOut}
 private withinCap(message:InAppMessage,session:string,now:number){const cap=this.caps[message.key];return !cap||cap.count<message.maxLifetime&&(cap.session!==session||cap.sessionCount<message.perSession)&&now>=cap.at&&now-cap.at>=message.cooldownHours*3600000}
 private close(){this.epoch++;const old=this.active;this.active=undefined;old?.close()}
 optOut(value=true){this.optedOut=value;this.close();try{if(value)this.deps.store.set(this.storage+':optout','1');else this.deps.store.remove(this.storage+':optout')}catch{}}
 clear(){this.close();this.snapshot.clear();this.caps=Object.create(null);this.subjectId=undefined;this.behavior=undefined;try{this.deps.store.remove(this.storage+':behavior');this.deps.store.remove(this.storage)}catch{}}
 shutdown(){this.close();this.snapshot.clear();this.caps=Object.create(null);this.subjectId=undefined;this.behavior=undefined}
}
