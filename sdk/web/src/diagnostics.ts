const publicRoutes=new Set(['/','/shop','/stores','/clinics','/groomers','/coaches','/schools','/pansions','/store/basket','/store/basket/invoice','/payment','/consultations/buy']);
export function diagnosticRoute(value:unknown):string {
 if(typeof value!=='string'||value.length>2000)return 'unknown';let path=value;
 try{if(!path.startsWith('/'))path=new URL(path).pathname;else path=path.split(/[?#]/)[0]!}catch{return 'unknown'}
 path=path.replace(/\/$/,'')||'/';if(publicRoutes.has(path))return path;
 if(/^\/store\/products\/(?:[0-9]{1,20}|:id)$/.test(path))return '/store/products/:id';
 if(/^\/(clinic|coach|groomer|school|pansion)\/(?:center|clinic|coach|groomer|school|pansion|finalize-center-reserve|finalize-reserve)-(?:[0-9]{1,20}|:id)$/.test(path))return path.replace(/-(?:[0-9]+|:id)$/,'-:id');
 return 'unknown';
}
export function diagnosticDevice(value:unknown):string {
 if(typeof value!=='string'||value.length>2048)return 'unknown';const ua=value.toLowerCase();if(/bot|crawler|spider/.test(ua))return 'unknown';
 if(/ipad|tablet|kindle|silk\//.test(ua)||ua.includes('android')&&!ua.includes('mobile'))return 'tablet';
 if(/iphone|ipod|windows phone/.test(ua)||ua.includes('android')&&ua.includes('mobile'))return 'mobile';
 return /windows nt|macintosh|x11/.test(ua)?'desktop':'unknown';
}
import type {Consent,DiagnosticsOptions} from './types';
import {DIAGNOSTIC_METRICS} from '../../../console/shared/diagnostics/metrics';
export {DIAGNOSTIC_METRICS};
const errorTypes=new Set(['Error','TypeError','ReferenceError','SyntaxError','RangeError','URIError','EvalError','AggregateError','UnhandledRejection']);
const version=(value:unknown)=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/.test(value)&&!/\s/.test(value)?value:'unknown';
function script(value:unknown):string{
 if(typeof value!=='string'||!value||value.length>2048||value.includes('..')||value.startsWith('//')||/[\x00-\x20\x7f]/.test(value))return 'unknown';
 try{let path:string;if(value.startsWith('/'))path=value.split(/[?#]/)[0]!;else{const url=new URL(value);if(!['https:','http:'].includes(url.protocol))return 'unknown';path=url.pathname}
  return /^\/[A-Za-z0-9_./-]{1,180}[.](?:js|mjs|wasm)$/.test(path)&&!/[\s\r\n]/.test(path)?path:'unknown';
 }catch{return 'unknown'}
}
const position=(value:unknown)=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=10000000?value:0;
export function sanitizeError(input:{name?:unknown;script?:unknown;line?:unknown;column?:unknown;appVersion?:unknown;pageRoute?:unknown;deviceClass?:unknown}):Record<string,unknown>{
 return {error_type:typeof input.name==='string'&&errorTypes.has(input.name)?input.name:'Error',script_path:script(input.script),line:position(input.line),column:position(input.column),app_version:version(input.appVersion),...(input.pageRoute!==undefined?{page_route:diagnosticRoute(input.pageRoute)}:{}),...(input.deviceClass!==undefined?{device_class:['desktop','mobile','tablet','unknown'].includes(String(input.deviceClass))?input.deviceClass:'unknown'}:{})};
}
export function metricPayload(metric:string,value:unknown,appVersion:unknown):Record<string,unknown>|null{
 if(!Object.prototype.hasOwnProperty.call(DIAGNOSTIC_METRICS,metric)||typeof value!=='number'||!Number.isFinite(value)||value<0||value>(metric==='cls'?100:3600000))return null;
 return {metric,value,app_version:version(appVersion)};
}
export function diagnosticProperties(name:string,properties:Record<string,unknown>|undefined):Record<string,unknown>|null{
 try{if(name==='$error')return sanitizeError({name:properties?.error_type,script:properties?.script_path,line:properties?.line,column:properties?.column,appVersion:properties?.app_version,pageRoute:properties?.page_route,deviceClass:properties?.device_class});if(name==='$performance')return typeof properties?.metric==='string'?metricPayload(properties.metric,properties.value,properties.app_version):null;return null}catch{return null}
}
interface CaptureClient {getConsent():Consent;track(name:string,properties?:Record<string,unknown>):void;flush?(unloading?:boolean):Promise<boolean>}
interface CaptureDeps {random?:()=>number;now?:()=>number;/**0 only for consent already valid at page initialization. */since?:number;excludeUrls?:readonly string[]}
function stackLocation(raw:unknown):{script?:string;line?:number;column?:number}{
 if(typeof raw!=='string')return {};
 for(const frame of raw.slice(0,16000).split('\n').slice(1,12)){
  const found=frame.match(/((?:https?:\/\/|\/)[^\s()]+[.](?:js|mjs|wasm)(?:\?[^\s()]*)?):(\d+):(\d+)\)?\s*$/);
  if(found)return {script:found[1],line:Number(found[2]),column:Number(found[3])};
 }
 return {};
}
/** Opt-in web diagnostics. No raw Error message/stack or request/response content leaves this module. */
export function installDiagnostics(client:CaptureClient,options:DiagnosticsOptions,win:Window=window,deps:CaptureDeps={}):()=>void{
 const consent=()=>client.getConsent()==='analytics'||client.getConsent()==='full';if(!consent())return ()=>{};
 const cleanups:(()=>void)[]=[],observers:PerformanceObserver[]=[],processors=new Map<PerformanceObserver,(entries:PerformanceEntry[])=>void>();let disposed=false;
 const allowed=()=>!disposed&&consent(),now=deps.now??Date.now,appVersion=version(options.appVersion);
 function budget(limit:number){let opened=now(),count=0;return ()=>{const time=now();if(time<opened||time-opened>=60000){opened=time;count=0}if(count>=limit)return false;count++;return true}}
 const errorsBudget=budget(20),networkBudget=budget(20);

 function resourceKey(value:unknown):string|undefined{if(typeof value!=='string'||value.length>2048)return;try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)?url.origin+url.pathname:undefined}catch{return}}
 const excluded=new Set((deps.excludeUrls??[]).map(resourceKey).filter((value):value is string=>!!value));
 function sdkResource(entry:PerformanceResourceTiming){if(!excluded.size)return false;const key=resourceKey(entry.name);return !key||excluded.has(key)}

 function listen(type:string,callback:EventListener){win.addEventListener(type,callback,true);cleanups.push(()=>win.removeEventListener(type,callback,true))}
 if(options.errors!==false){
  listen('error',event=>{if(!allowed()||!errorsBudget())return;try{const value=event as ErrorEvent,raw=value.error as {name?:unknown;stack?:unknown}|null;const location=value.filename?{script:value.filename,line:value.lineno,column:value.colno}:stackLocation(raw?.stack);client.track('$error',sanitizeError({name:raw?.name,...location,appVersion,pageRoute:diagnosticRoute(win.location?.pathname),deviceClass:diagnosticDevice(win.navigator?.userAgent)}))}catch{}});
  listen('unhandledrejection',event=>{if(!allowed()||!errorsBudget())return;try{const reason=(event as PromiseRejectionEvent).reason as {name?:unknown;stack?:unknown}|null;const name=reason&&typeof reason==='object'&&typeof reason.name==='string'&&errorTypes.has(reason.name)?reason.name:'UnhandledRejection';const location=reason&&typeof reason==='object'?stackLocation(reason.stack):{};client.track('$error',sanitizeError({name,...location,appVersion,pageRoute:diagnosticRoute(win.location?.pathname),deviceClass:diagnosticDevice(win.navigator?.userAgent)}))}catch{}});
 }
 let sampled=false;
 try{const percent=options.performanceSamplePercent??5,random=(deps.random??Math.random)();sampled=typeof percent==='number'&&Number.isFinite(percent)&&percent>=0&&percent<=100&&Number.isFinite(random)&&random>=0&&random<1&&random*100<percent}catch{}
 if(options.performance!==false&&sampled){
  const since=deps.since??(typeof win.performance?.now==='function'?win.performance.now():1),fullPage=since===0,sent=new Set<string>();let lcp:number|undefined,cls=0,windowScore=0,windowStart=Number.NEGATIVE_INFINITY,lastShift=Number.NEGATIVE_INFINITY,clsSupported=false,finalized=false;
  function emit(metric:string,value:unknown,once=false){if(!allowed()||(once&&sent.has(metric))||(metric!=='cls'&&value===0))return;const payload=metricPayload(metric,value,appVersion);if(!payload)return;if(once)sent.add(metric);try{client.track('$performance',payload)}catch{}}
  function navigation(){if(!fullPage||!allowed())return;try{
   const entry=win.performance?.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined;
   if(entry){emit('navigation_duration',entry.duration,true);emit('ttfb',entry.responseStart-entry.startTime,true);emit('dom_content_loaded',entry.domContentLoadedEventEnd-entry.startTime,true);emit('load',entry.loadEventEnd-entry.loadEventStart,true)}
   const paint=win.performance?.getEntriesByType('paint').find(item=>item.name==='first-contentful-paint');if(paint)emit('fcp',paint.startTime,true);
  }catch{}}
  if(fullPage){listen('load',()=>navigation());if(win.document.readyState==='complete'){const timer=setTimeout(navigation,0);cleanups.push(()=>clearTimeout(timer))}}
  const Observer=(win as unknown as {PerformanceObserver?:typeof PerformanceObserver}).PerformanceObserver;
  function observe(type:string,callback:(entries:PerformanceEntry[])=>void):boolean{
   if(!Observer||(Array.isArray(Observer.supportedEntryTypes)&&!Observer.supportedEntryTypes.includes(type)))return false;
   try{const observer=new Observer(list=>{if(!allowed())return;try{callback(list.getEntries().slice(0,1000))}catch{}});observer.observe({type,buffered:true});observers.push(observer);processors.set(observer,callback);return true}catch{return false}
  }
  observe('resource',entries=>{for(const entry of entries){try{const item=entry as PerformanceResourceTiming;if(item.startTime<since||!['fetch','xmlhttprequest'].includes(item.initiatorType)||!Number.isFinite(item.duration)||item.duration<=0||sdkResource(item))continue;if(!networkBudget())break;emit('network_duration',item.duration)}catch{}}});
  if(fullPage){
   observe('largest-contentful-paint',entries=>{for(const entry of entries)if(Number.isFinite(entry.startTime)&&entry.startTime>=0)lcp=entry.startTime});
   clsSupported=observe('layout-shift',entries=>{for(const entry of entries){const item=entry as PerformanceEntry&{hadRecentInput?:boolean;value?:number};if(!item.hadRecentInput&&typeof item.value==='number'&&Number.isFinite(item.value)&&item.value>=0&&Number.isFinite(item.startTime)&&item.startTime>=0){if(item.startTime-lastShift<1000&&item.startTime-windowStart<5000)windowScore+=item.value;else{windowScore=item.value;windowStart=item.startTime}lastShift=item.startTime;cls=Math.max(cls,windowScore)}}});
  }
  function finalize(){if(finalized||!allowed())return;for(const [observer,process]of processors)try{process(observer.takeRecords().slice(0,1000))}catch{}finalized=true;navigation();if(lcp!==undefined)emit('lcp',lcp,true);if(clsSupported)emit('cls',cls,true);try{void client.flush?.(true)}catch{}}
  listen('visibilitychange',()=>{if(win.document.visibilityState==='hidden')finalize()});listen('pagehide',()=>finalize());
 }
 return ()=>{disposed=true;for(const observer of observers)try{observer.disconnect()}catch{}for(const cleanup of cleanups)try{cleanup()}catch{}};
}
