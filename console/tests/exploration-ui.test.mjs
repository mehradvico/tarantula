
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as vue from 'vue'
import {renderToString} from 'vue/server-renderer'
import {loadSfc} from './helpers/renderSfc.mjs'
import {useLocale} from '../app/composables/useLocale.ts'
import {defaultExploreQuery} from '../shared/reports/exploration.ts'
for(const key of ['ref','shallowRef','computed','watch','onMounted','onBeforeUnmount','nextTick','unref','useId'])globalThis[key]=vue[key]
let cookie=vue.ref('en'),states=new Map()
globalThis.useCookie=()=>cookie;globalThis.useState=(key,initial)=>{if(!states.has(key))states.set(key,vue.ref(initial()));return states.get(key)}
globalThis.useRoute=()=>({query:{}});globalThis.useLocale=useLocale;globalThis.definePageMeta=()=>{};globalThis.navigateTo=()=>{}
const page=await loadSfc('app/pages/reports-explore.vue',false),chart=await loadSfc('app/components/ReportChart.vue'),actualPeriod=await loadSfc('app/components/AnalyticsPeriod.vue',false)
const dataset={id:'events',label:'رویدادهای وب',description:'شمارش مستقیم رخدادهای ثبت‌شده، به‌جز heartbeat؛ شمار یکتای گروه‌ها را جمع نکنید.',dimensions:[{id:'day',label:'تاریخ',type:'date'},{id:'page',label:'صفحه',type:'path'}],measures:[{id:'events',label:'تعداد رویداد',type:'number'},{id:'users',label:'بازدیدکنندهٔ یکتا',type:'number'}]}
globalThis.Document=class Document{};globalThis.ShadowRoot=class ShadowRoot{};globalThis.document=Object.assign(new Document(),{activeElement:null})
const node=(type,text='')=>({type,text,children:[],props:{},parent:null,tagName:type.toUpperCase(),value:'',addEventListener(){},removeEventListener(){},getRootNode(){return globalThis.document}})
const renderer=vue.createRenderer({
 createElement:tag=>node(tag),createText:text=>node('#text',text),createComment:text=>node('#comment',text),
 setText:(el,text)=>el.text=text,setElementText:(el,text)=>{el.text=text;el.children=[]},patchProp:(el,key,old,value)=>el.props[key]=value,
 insert:(el,parent,anchor)=>{if(el.parent){el.parent.children=el.parent.children.filter(item=>item!==el)};el.parent=parent;let at=parent.children.indexOf(anchor);parent.children.splice(at<0?parent.children.length:at,0,el)},
 remove:el=>{if(el.parent)el.parent.children=el.parent.children.filter(item=>item!==el)},parentNode:el=>el.parent,nextSibling:el=>el.parent?.children[el.parent.children.indexOf(el)+1]??null,
})
function text(el){return (el.type==='#comment'?'':el.text)+el.children.map(text).join('')}
function nodes(el,condition){return [...(condition(el)?[el]:[]),...el.children.flatMap(child=>nodes(child,condition))]}
const button=(root,label)=>nodes(root,el=>el.type==='button'&&text(el)===label)[0]
const flush=async()=>{await new Promise(resolve=>setImmediate(resolve));await vue.nextTick()}
function mount(component=page){
 const app=renderer.createApp(component),root=node('root');app.config.globalProperties.$t=useLocale().t
 app.component('NuxtLink',{props:['to'],setup:(props,{slots})=>()=>vue.h('a',{href:props.to},slots.default?.())})
 app.component('SearchableSelect',{props:['label','options','modelValue'],emits:['update:modelValue'],setup:(props,{emit})=>()=>vue.h('select',{'aria-label':props.label,value:props.modelValue,onChange:event=>emit('update:modelValue',event.target.value)},props.options.map(option=>vue.h('option',{value:option.value},option.raw?option.label:useLocale().t(option.label))))})
 app.component('AnalyticsPeriod',actualPeriod);app.component('DashboardResultCard',{props:['result'],setup:props=>()=>vue.h('article',props.result.title)});app.component('ReportChart',{render:()=>vue.h('div')});app.mount(root);return {app,root}
}
test('actual explorer runs, clears stale results on edits, saves and updates the same definition',async()=>{
 const calls=[];let pendingResolve,queryCount=0
 globalThis.$fetch=async(url,options={})=>{
  calls.push({url,options})
  if(url==='/api/reports/catalog')return [dataset]
  if(url==='/api/reports'&&!options.method)return []
  if(url==='/api/reports/explore'){
   if(++queryCount===2)return new Promise(resolve=>{pendingResolve=resolve})
   return {query:options.body,columns:[...dataset.dimensions.slice(0,1),...dataset.measures],rows:[{day:'2026-11-20',events:4,users:2}],truncated:false,generatedAt:'2026-11-22T12:00:00Z'}
  }
  if(options.method==='POST'||options.method==='PUT')return {id:'report1',createdAt:'2026-11-22T12:00:00Z',updatedAt:'2026-11-22T12:00:00Z',version:options.method==='PUT'?2:1,...options.body}
  throw Error('Unexpected URL '+url)
 }
 const {app,root}=mount();await flush()
 assert.ok(text(root).includes('Custom analysis'));assert.ok(text(root).includes('Group by up to two fields'));assert.ok(!/[\u0600-\u06ff]/.test(text(root)),'English explorer contains untranslated interface text')
 await button(root,'Run report').props.onClick();await flush();assert.ok(text(root).includes('Report results'));assert.ok(text(root).includes('4'))
 const name=nodes(root,el=>el.type==='input'&&el.props['aria-label']==='New report name')[0];name.props['onUpdate:modelValue']('Activity');await vue.nextTick()
 await button(root,'Save report settings').props.onClick();await flush();assert.ok(text(root).includes('Editing version 1'))
 await button(root,'Save changes').props.onClick();await flush();assert.ok(text(root).includes('Editing version 2'))
 assert.equal(calls.find(call=>call.options.method==='PUT').options.body.expectedVersion,1)
 const running=button(root,'Run report').props.onClick();await flush()
 const period=nodes(root,el=>el.type==='select'&&el.props['aria-label']==='Date range')[0];period.props.onChange({target:{value:'30'}});await flush()
 assert.equal(calls.filter(call=>call.url==='/api/reports/explore').at(-1).options.signal.aborted,true)
 pendingResolve({rows:[{events:99}],columns:[],generatedAt:'2026-11-22T12:00:00Z'});await running;await flush()
 assert.ok(!text(root).includes('Report results'),'A response for the old query must not reappear after a filter change')
 app.unmount()
})
test('actual chart renders gap-aware daily data with English labels and exact values',async()=>{
 const table={query:{dimensions:['day']},columns:[dataset.dimensions[0],dataset.measures[0]],rows:[{day:'2026-11-20',events:2},{day:'2026-11-22',events:4}]}
 const app=vue.createSSRApp(chart,{table,visualization:{kind:'line',measure:'events'}}),html=await renderToString(app)
 assert.ok(html.includes('Event count by Date'));assert.ok(html.includes('Nov'));assert.ok(!/[\u0600-\u06ff]/.test(html));assert.equal((html.match(/class="series"/g)||[]).length,2)
})

test('late history cannot reopen a report deleted while its history was loading',async()=>{
 states=new Map();const beforeWindow=globalThis.window;globalThis.window={confirm:()=>true}
 const item={type:'explore',id:'gone',name:'Deleted analysis',query:defaultExploreQuery(),visualization:{kind:'table',measure:'events'},createdAt:'2026-11-22T12:00:00Z',updatedAt:'2026-11-22T12:00:00Z',version:1}
 let resolveHistory
 globalThis.$fetch=async(url,options={})=>{
  if(url==='/api/reports/catalog')return [dataset]
  if(url==='/api/reports')return [item]
  if(url.endsWith('/history'))return new Promise(resolve=>{resolveHistory=resolve})
  if(options.method==='DELETE')return null
  throw Error('Unexpected request '+url)
 }
 const {app,root}=mount();await flush()
 try{
  const pending=nodes(root,el=>el.type==='button'&&el.props['aria-label']==='Configuration history: Deleted analysis')[0].props.onClick()
  await flush();await nodes(root,el=>el.type==='button'&&el.props['aria-label']==='Delete report')[0].props.onClick();await flush()
  resolveHistory({version:1,revisions:[]});await pending;await flush()
  assert.equal(nodes(root,el=>el.props.class==='revision-list').length,0)
 }finally{app.unmount();globalThis.window=beforeWindow}
})

test('actual dashboard builder adds a saved analysis, saves its layout and renders shared-period results',async()=>{
 states=new Map();const dashboardPage=await loadSfc('app/pages/dashboards.vue',false),calls=[]
 const report={type:'explore',id:'events',name:'Web activity',query:defaultExploreQuery(),visualization:{kind:'line',measure:'events'},version:1}
 let savedBoard
 globalThis.$fetch=async(url,options={})=>{
  calls.push({url,options})
  if(url==='/api/reports')return [report]
  if(url==='/api/dashboards'&&!options.method)return []
  if(url==='/api/dashboards'&&options.method==='POST'){savedBoard={id:'board',version:1,createdAt:'2026-11-22T12:00:00Z',updatedAt:'2026-11-22T12:00:00Z',...options.body};return savedBoard}
  if(url==='/api/dashboards/board/results')return {id:'board',name:savedBoard.name,version:1,...savedBoard.spec,generatedAt:'2026-11-22T12:00:00Z',cards:savedBoard.spec.cards.map(card=>({...card,table:{query:report.query,columns:[],rows:[]},visualization:report.visualization}))}
  throw Error('Unexpected dashboard request '+url)
 }
 const {app,root}=mount(dashboardPage);await flush()
 try{
  assert.ok(text(root).includes('Dashboard builder'));assert.ok(!/[\u0600-\u06ff]/.test(text(root)))
  button(root,'Add card').props.onClick();await flush()
  nodes(root,el=>el.type==='input'&&el.props['aria-label']==='Dashboard name')[0].props['onUpdate:modelValue']('Admin overview');await vue.nextTick()
  await button(root,'Save and display').props.onClick();await flush()
  assert.equal(savedBoard.spec.cards.length,1);assert.equal(savedBoard.spec.cards[0].reportId,'events');assert.equal(savedBoard.spec.columns,2)
  assert.ok(text(root).includes('Admin overview'));assert.ok(text(root).includes('Web activity'))
  const range=nodes(root,el=>el.type==='select'&&el.props['aria-label']==='Shared date range')[0]
  range.props.onChange({target:{value:'30'}});await flush()
  const request=calls.filter(call=>call.url.endsWith('/results')).at(-1);assert.equal(request.options.query.days,30);assert.equal(savedBoard.spec.days,7)
  button(root,'Edit dashboard').props.onClick();await flush();await button(root,'Back to dashboard').props.onClick();await flush()
  assert.equal(nodes(root,el=>el.type==='article').length,1,'Returning from the editor must restore the saved dashboard results')
 }finally{app.unmount()}
})

test('leaving the dashboard while save is pending never starts invisible report work',async()=>{
 states=new Map();const dashboardPage=await loadSfc('app/pages/dashboards.vue',false)
 let resolveSave,body,resultCalls=0
 globalThis.$fetch=async(url,options={})=>{
  if(url==='/api/reports')return [{id:'source',name:'Activity',query:defaultExploreQuery(),visualization:{kind:'table',measure:'events'}}]
  if(url==='/api/dashboards'&&!options.method)return []
  if(url==='/api/dashboards'&&options.method==='POST'){body=options.body;return new Promise(resolve=>{resolveSave=resolve})}
  if(url.endsWith('/results')){resultCalls++;return {cards:[],generatedAt:'2026-11-22T12:00:00Z'}}
  throw Error('Unexpected URL '+url)
 }
 const {app,root}=mount(dashboardPage);await flush();button(root,'Add card').props.onClick();await flush()
 nodes(root,el=>el.type==='input'&&el.props['aria-label']==='Dashboard name')[0].props['onUpdate:modelValue']('Pending');await vue.nextTick()
 const pending=button(root,'Save and display').props.onClick();await flush();app.unmount()
 resolveSave({id:'saved',version:1,createdAt:'2026-11-22T12:00:00Z',updatedAt:'2026-11-22T12:00:00Z',...body});await pending;await flush()
 assert.equal(resultCalls,0)
})

test('a chart dashboard card includes a keyboard-accessible exact-values table',async()=>{
 const component=await loadSfc('app/components/DashboardResultCard.vue'),app=vue.createSSRApp(component,{result:{id:'card',reportId:'report',title:'Daily visits',visualization:{kind:'line',measure:'events'},table:{query:defaultExploreQuery(),columns:[dataset.dimensions[0],dataset.measures[0]],rows:[{day:'2026-11-20',events:14}],truncated:false}}})
 app.component('ReportChart',{render:()=>vue.h('svg')});app.component('NuxtLink',{props:['to'],setup:(props,{slots})=>()=>vue.h('a',{href:props.to},slots.default?.())})
 const html=await renderToString(app);assert.ok(html.includes('<details'));assert.match(html,/<summary[^>]*>[\s\S]*?Values table[\s\S]*?<\/summary>/);assert.match(html,/<table(?:\s|>)/);assert.ok(html.includes('14'));assert.ok(!/[\u0600-\u06ff]/.test(html))
})

test('actual Remote Config editor keeps drafts private until an explicit publish action',async()=>{
 states=new Map();const component=await loadSfc('app/pages/growth-config.vue',false),calls=[]
 let state={version:0,draft:{flags:[]},published:null,history:[],updatedAt:'2026-11-22T00:00:00Z'}
 globalThis.$fetch=async(url,options={})=>{
  calls.push({url,options})
  if(url==='/api/growth/config'&&!options.method)return state
  if(url==='/api/growth/config'&&options.method==='PUT'){state={...state,version:state.version+1,draft:options.body.spec};return state}
  if(url==='/api/growth/config/publish'){state={...state,version:state.version+1,published:{schemaVersion:1,projectId:'pastil',version:state.version+1,publishedAt:'2026-11-22T00:00:00Z',...state.draft}};return state}
  throw Error('Unexpected config request '+url)
 }
 const {app,root}=mount(component);await flush()
 try{
  assert.ok(text(root).includes('Remote Config'));assert.ok(!/[\u0600-\u06ff]/.test(text(root)))
  button(root,'Add parameter').props.onClick();await flush()
  nodes(root,el=>el.type==='input'&&el.props['aria-label']==='Parameter key')[0].props['onUpdate:modelValue']('checkout_test');await vue.nextTick()
  await button(root,'Save draft').props.onClick();await flush();assert.equal(state.published,null);assert.equal(state.draft.flags[0].key,'checkout_test')
  await button(root,'Publish configuration').props.onClick();await flush();assert.equal(state.published.version,2);assert.equal(calls.at(-1).options.body.expectedVersion,1)
  assert.ok(text(root).includes('Published version 2'))
 }finally{app.unmount()}
})

test('valid small numeric config values remain publishable after loading from JSON',async()=>{
 states=new Map();const component=await loadSfc('app/pages/growth-config.vue',false)
 globalThis.$fetch=async()=>({version:1,draft:{flags:[{key:'threshold',value:0.0000001,enabled:true,rollout:100,salt:'stable_salt',conditions:{countries:[],languages:[],appVersions:[]}}]},published:null,history:[],updatedAt:'2026-11-22T00:00:00Z'})
 const {app,root}=mount(component);await flush()
 try{assert.equal(button(root,'Publish configuration').props.disabled,false)}finally{app.unmount()}
})
test('a config version conflict exposes a working refresh action to load the newer state',async()=>{
 states=new Map();const component=await loadSfc('app/pages/growth-config.vue',false);let reads=0
 globalThis.$fetch=async(_url,options={})=>{if(options.method==='PUT')throw {statusCode:409,data:{statusMessage:'growth_version_conflict'}};return {version:++reads,draft:{flags:[]},published:null,history:[],updatedAt:'2026-11-22T00:00:00Z'}}
 const {app,root}=mount(component);await flush()
 try{await button(root,'Save draft').props.onClick();await flush();const refresh=button(root,useLocale().t('تلاش دوباره'));assert.ok(refresh,'A stale loaded state needs an accessible refresh action');await refresh.props.onClick();await flush();assert.equal(reads,2);assert.ok(text(root).includes('Version 2'))}finally{app.unmount()}
})

test('actual app monitoring renders safe errors and keeps release edits from showing stale results',async()=>{
 states=new Map();const component=await loadSfc('app/pages/monitoring.vue',false);let calls=0
 globalThis.$fetch=async(_url,options={})=>{calls++;return {kind:options.query.kind,days:options.query.days,version:options.query.version??null,events:2,users:1,errors:[{type:'TypeError',script:'/_nuxt/app.js',line:2,column:4,version:'2.0',events:2,users:1,firstSeen:'2026-11-22T00:00:00Z',lastSeen:'2026-11-22T01:00:00Z'}],metrics:[],truncated:false,generatedAt:'2026-11-22T01:30:00Z'}}
 const {app,root}=mount(component);await flush()
 try{
  assert.ok(text(root).includes('App monitoring'));assert.ok(text(root).includes('TypeError'));assert.ok(!/[\u0600-\u06ff]/.test(text(root)))
  const version=nodes(root,el=>el.type==='input'&&el.props['aria-label']==='App version filter')[0];version.props['onUpdate:modelValue']('2.0');await vue.nextTick();assert.ok(!text(root).includes('TypeError'),'Editing the filter must clear results for the previous query')
  await button(root,'Show report').props.onClick();await flush();assert.equal(calls,2);assert.ok(text(root).includes('TypeError'))
 }finally{app.unmount()}
})

test('actual performance view renders metric units, exact percentiles and English labels',async()=>{
 states=new Map();const component=await loadSfc('app/pages/monitoring.vue',false)
 globalThis.$fetch=async(_url,options={})=>({kind:options.query.kind,days:7,version:null,events:options.query.kind==='performance'?2:0,users:options.query.kind==='performance'?1:0,errors:[],metrics:options.query.kind==='performance'?[{metric:'lcp',unit:'ms',version:'2.0',samples:2,users:1,p50:125,p95:250,minimum:125,maximum:250}]:[],truncated:false,generatedAt:'2026-11-22T01:30:00Z'})
 const {app,root}=mount(component);await flush()
 try{
  nodes(root,el=>el.type==='select'&&el.props['aria-label']==='Report type')[0].props.onChange({target:{value:'performance'}});await vue.nextTick();await button(root,'Show report').props.onClick();await flush()
  assert.ok(text(root).includes('Largest contentful paint (LCP)'));assert.ok(text(root).includes('Milliseconds'));assert.ok(text(root).includes('250'));assert.ok(!/[\u0600-\u06ff]/.test(text(root)))
 }finally{app.unmount()}
})
