import {describe,it,expect,vi} from 'vitest';
import {installDiagnostics,sanitizeError,metricPayload} from '../src/diagnostics';
import type {Consent} from '../src/types';
type Entry=Record<string,unknown>;
function setup(initial:Consent='analytics'){
 let consent=initial,now=0;const sent:{name:string;properties?:Record<string,unknown>}[]=[],handlers=new Map<string,Set<(event:any)=>void>>();
 const document={readyState:'complete',visibilityState:'visible'};
 const observers:MockObserver[]=[];
 class MockObserver {
  static supportedEntryTypes=['resource','largest-contentful-paint','layout-shift'];type='';disconnected=false;
  constructor(private callback:(entries:{getEntries:()=>Entry[]})=>void){observers.push(this)}
  pending:Entry[]=[];takeRecords(){const rows=this.pending;this.pending=[];return rows}
  observe(options:{type:string}){this.type=options.type}disconnect(){this.disconnected=true}
  fire(entries:Entry[]){this.callback({getEntries:()=>entries})}
 }
 const win={document,performance:{now:()=>now,getEntriesByType:(type:string)=>type==='navigation'?[{startTime:0,duration:1000,requestStart:100,responseStart:200,domContentLoadedEventEnd:700,loadEventEnd:900}]:type==='paint'?[{name:'first-contentful-paint',startTime:300}]:[]},PerformanceObserver:MockObserver,
  addEventListener:(type:string,handler:(event:any)=>void)=>{if(!handlers.has(type))handlers.set(type,new Set());handlers.get(type)!.add(handler)},removeEventListener:(type:string,handler:(event:any)=>void)=>handlers.get(type)?.delete(handler)};
 const client={getConsent:()=>consent,track:(name:string,properties?:Record<string,unknown>)=>sent.push({name,properties}),flush:vi.fn(async()=>true)};
 const fire=(type:string,event:unknown={})=>{for(const handler of handlers.get(type)??[])handler(event)};
 return {win:win as unknown as Window,document,observers,client,sent,fire,handlers,advance:(value:number)=>{now+=value},clock:()=>now,consent:(value:Consent)=>{consent=value}};
}
describe('privacy-restricted app diagnostics',()=>{
 it('never returns raw messages, query strings or arbitrary release/error fields',()=>{
  const error=sanitizeError({name:'TypeError',script:'https://cdn.test/_nuxt/app.js?token=SECRET#x',line:1,column:2,appVersion:'2.0',message:'user@example.test SECRET'} as any);
  expect(error).toEqual({error_type:'TypeError',script_path:'/_nuxt/app.js',line:1,column:2,app_version:'2.0'});expect(JSON.stringify(error)).not.toContain('SECRET');
  expect(sanitizeError({name:'private user@example.test',script:'file:///Users/alice/app.js',appVersion:'v2\n'})).toMatchObject({error_type:'Error',script_path:'unknown',app_version:'unknown'});
  expect(metricPayload('ttfb',-1,'2.0')).toBeNull();expect(metricPayload('cls',101,'2.0')).toBeNull();expect(metricPayload('cls',0,'2.0')).toMatchObject({metric:'cls',value:0});
 });
 it('does not install diagnostic capture without analytics consent and stops on withdrawal',()=>{
  const state=setup('none'),none=installDiagnostics(state.client,{errors:true,performance:true},state.win);expect(state.handlers.size).toBe(0);none();
  state.consent('analytics');const cleanup=installDiagnostics(state.client,{errors:true,performance:false,appVersion:'2.0'},state.win,{now:state.clock});
  state.fire('error',{error:{name:'TypeError',message:'SECRET'},filename:'https://app.test/a.js?token=SECRET',lineno:4,colno:5,message:'SECRET'});state.fire('unhandledrejection',{reason:'SECRET user@example.test'});
  expect(state.sent).toHaveLength(2);expect(JSON.stringify(state.sent)).not.toContain('SECRET');expect(state.sent[1]?.properties?.error_type).toBe('UnhandledRejection');
  state.consent('none');state.fire('error',{filename:'/a.js'});expect(state.sent).toHaveLength(2);cleanup();expect([...state.handlers.values()].every(set=>set.size===0)).toBe(true);
 });
 it('bounds error capture and contains throwing error getters',()=>{
  const state=setup(),cleanup=installDiagnostics(state.client,{errors:true,performance:false},state.win,{now:state.clock});
  for(let i=0;i<30;i++)state.fire('error',{filename:'/a.js',lineno:1,colno:0,error:{name:'Error'}});expect(state.sent).toHaveLength(20);
  state.advance(60001);state.fire('error',{filename:'/a.js',lineno:1,colno:0,error:{name:'Error'}});expect(state.sent).toHaveLength(21);
  const bad={get name(){throw Error('private getter')}};expect(()=>state.fire('error',{error:bad})).not.toThrow();cleanup();
 });
 it('captures bounded numeric timings and one final LCP/CLS sample without emitting resource URLs',async()=>{
  vi.useFakeTimers();const state=setup(),cleanup=installDiagnostics(state.client,{errors:false,performance:true,performanceSamplePercent:100,appVersion:'2.0'},state.win,{random:()=>0,now:state.clock,since:0});
  try{
   await vi.advanceTimersByTimeAsync(1);
   state.observers.find(item=>item.type==='resource')!.fire([{startTime:10,duration:120,initiatorType:'fetch',get name(){throw Error('URL must not be read')}}]);
   state.observers.find(item=>item.type==='largest-contentful-paint')!.fire([{startTime:450}]);
   state.observers.find(item=>item.type==='layout-shift')!.fire([{startTime:20,value:0.12,hadRecentInput:false},{startTime:40,value:1,hadRecentInput:true}]);
   state.document.visibilityState='hidden';state.fire('visibilitychange');state.fire('pagehide');
   const metrics=state.sent.filter(row=>row.name==='$performance').map(row=>row.properties!);expect(metrics).toContainEqual({metric:'ttfb',value:200,app_version:'2.0'});expect(metrics).toContainEqual({metric:'lcp',value:450,app_version:'2.0'});expect(metrics).toContainEqual({metric:'cls',value:0.12,app_version:'2.0'});expect(metrics.filter(row=>row.metric==='lcp')).toHaveLength(1);expect(state.client.flush).toHaveBeenCalledWith(true);
  }finally{cleanup();vi.useRealTimers()}
  expect(state.observers.every(item=>item.disconnected)).toBe(true);expect([...state.handlers.values()].every(set=>set.size===0)).toBe(true);
 });
 it('does not backfill pre-consent page vitals and caps resource timing capture',()=>{
  const state=setup(),cleanup=installDiagnostics(state.client,{errors:false,performance:true,performanceSamplePercent:100},state.win,{random:()=>0,now:state.clock,since:100});
  expect(state.observers.map(item=>item.type)).toEqual(['resource']);const observer=state.observers[0]!;
  observer.fire([{startTime:50,duration:100,initiatorType:'fetch'},{startTime:150,duration:80,initiatorType:'fetch'}]);expect(state.sent).toHaveLength(1);
  observer.fire(Array.from({length:100},()=>({startTime:200,duration:50,initiatorType:'fetch'})));expect(state.sent).toHaveLength(20);cleanup();
  const off=setup(),offCleanup=installDiagnostics(off.client,{performance:true,performanceSamplePercent:0,errors:false},off.win);expect(off.observers).toHaveLength(0);offCleanup();
 });
});

it('CLS uses the largest five-second burst with gaps below one second',()=>{
 const state=setup(),cleanup=installDiagnostics(state.client,{performance:true,performanceSamplePercent:100,errors:false},state.win,{random:()=>0,now:state.clock,since:0});
 try{
  state.observers.find(item=>item.type==='layout-shift')!.fire([{startTime:10,value:0.1},{startTime:500,value:0.2},{startTime:2000,value:0.4},{startTime:2200,value:0.5},{startTime:7300,value:0.9}]);
  state.fire('pagehide');expect(state.sent.find(row=>row.properties?.metric==='cls')?.properties?.value).toBeCloseTo(0.9,8);
 }finally{cleanup()}
});

it('never measures the collector or Remote Config requests as application network performance',()=>{
 const state=setup(),cleanup=installDiagnostics(state.client,{performance:true,performanceSamplePercent:100,errors:false},state.win,{random:()=>0,now:state.clock,since:100,excludeUrls:['https://collector.test/v1/collect','https://collector.test/client/config']});
 try{
  state.observers.find(item=>item.type==='resource')!.fire([{name:'https://collector.test/v1/collect?k=public',initiatorType:'fetch',startTime:200,duration:30},{name:'https://collector.test/client/config?k=public',initiatorType:'fetch',startTime:200,duration:20},{name:'https://api.app.test/products?private=SECRET',initiatorType:'fetch',startTime:200,duration:40}]);
  expect(state.sent).toHaveLength(1);expect(state.sent[0]?.properties?.value).toBe(40);expect(JSON.stringify(state.sent)).not.toContain('SECRET');
 }finally{cleanup()}
});
it('flushes pending observer records before finalizing page vitals',()=>{
 const state=setup(),cleanup=installDiagnostics(state.client,{performance:true,performanceSamplePercent:100,errors:false},state.win,{random:()=>0,now:state.clock,since:0});
 try{
  state.observers.find(item=>item.type==='largest-contentful-paint')!.pending.push({startTime:700});state.observers.find(item=>item.type==='layout-shift')!.pending.push({startTime:600,value:0.25,hadRecentInput:false});state.fire('pagehide');
  expect(state.sent.find(row=>row.properties?.metric==='lcp')?.properties?.value).toBe(700);expect(state.sent.find(row=>row.properties?.metric==='cls')?.properties?.value).toBe(0.25);
 }finally{cleanup()}
});
