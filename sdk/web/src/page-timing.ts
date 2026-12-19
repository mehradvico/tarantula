import { campaignProperties } from './campaign';
import {randomId} from './ids';
import {SESSION_TIMEOUT_MS} from './session';
import type {TarantulaClient} from './client';

/** Cumulative visible time, tied to one page view. Uses the existing heartbeat; creates no timer. */
export function createPageTiming(client:TarantulaClient,win:Window){
 const doc=win.document,clock=()=>win.performance.now();
 let path='',viewId='',activeMs=0,limited=false,published=-1,last=clock(),visible=doc.visibilityState==='visible',hiddenAt=0,stopped=false;
 let consent=client.getConsent(),subject:string|undefined,session:string|undefined;
 const allowed=()=>client.getConsent()==='analytics'||client.getConsent()==='full';
 function begin(){
  path=win.location.pathname;viewId=randomId('pv');activeMs=0;limited=false;published=-1;last=clock();visible=doc.visibilityState==='visible';hiddenAt=visible?0:Date.now();consent=client.getConsent();subject=allowed()?client.assignmentSubject():undefined;
  client.track('$pageview', { path, viewId, ...campaignProperties(win.location.href) });session=client.measurementSession();
 }
 function identityChanged(){return consent!==client.getConsent()||subject!==(allowed()?client.assignmentSubject():undefined)||session!==client.measurementSession()}
 function checkpoint(force=false){
  if(stopped)return;
  // Never measure time from before consent or attach the previous visitor's time after reset().
  if(identityChanged()){begin();return;}
  const now=clock(),elapsed=Math.max(0,now-last);last=now;
  if(allowed()&&visible){
   if(elapsed>60000)limited=true;activeMs+=Math.min(elapsed,60000);
   if(activeMs>86400000){activeMs=86400000;limited=true;}
  }
  visible=doc.visibilityState==='visible';
  const value=Math.floor(activeMs);
  if(allowed()&&(force||value-published>=1000)&&value!==published){
   client.track('$page_engagement',{viewId,activeMs:value,limited});published=value;
  }
 }
 function navigate(){
  if(stopped)return false;
  if(identityChanged()){begin();return true;}
  if(path===win.location.pathname)return false;
  checkpoint(true);begin();return true;
 }
 function beforeNavigation(url?:string|URL|null){
  if(url==null)return;
  try{if(new URL(String(url),win.location.href).pathname!==path)checkpoint(true);}catch{}
 }
 function visibility(){
  if(doc.visibilityState==='visible'){
   if(hiddenAt&&Date.now()-hiddenAt>=SESSION_TIMEOUT_MS){begin();return;}
   checkpoint();hiddenAt=0;
  }else{checkpoint(true);hiddenAt=Date.now();}
 }
 function hide(){checkpoint(true);visible=false;hiddenAt=Date.now();}
 function show(){visibility();navigate();}
 function stateChanged(){
  // Switching between analytics and full preserves the same anonymous visit.
  // Withdrawal, a new grant or reset starts a separate measurement boundary.
  const next=client.getConsent(),nextSubject=allowed()?client.assignmentSubject():undefined;
  if((consent==='analytics'||consent==='full')&&allowed()&&subject===nextSubject){consent=next;checkpoint();}
  else begin();
 }
 const unsubscribe=client.onStateChange(()=>{if(!stopped)stateChanged()});
 doc.addEventListener('visibilitychange',visibility);win.addEventListener('pageshow',show);
 begin();
 return {checkpoint,beforeNavigation,navigate,hide,stop(){stopped=true;unsubscribe();doc.removeEventListener('visibilitychange',visibility);win.removeEventListener('pageshow',show);}};
}
