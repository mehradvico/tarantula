import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as vue from 'vue'
import {loadSfc} from './helpers/renderSfc.mjs'
import {useLocale} from '../app/composables/useLocale.ts'
for(const key of ['ref','computed','watch','onMounted','onBeforeUnmount','nextTick','unref','useId'])globalThis[key]=vue[key]
let cookie=vue.ref('en'),states=new Map()
globalThis.useCookie=()=>cookie;globalThis.useState=(key,initial)=>{if(!states.has(key))states.set(key,vue.ref(initial()));return states.get(key)}
globalThis.useLocale=useLocale;globalThis.definePageMeta=()=>{};globalThis.navigateTo=()=>{}
const page=await loadSfc('app/pages/growth-alerts.vue',false)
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

function mount(){
 const app=renderer.createApp(page),root=node('root')
 app.component('NuxtLink',{props:['to'],setup:(props,{slots})=>()=>vue.h('a',{href:props.to},slots.default?.())})
 app.component('SearchableSelect',{props:['label','options','modelValue'],emits:['update:modelValue'],setup:(props,{emit})=>()=>vue.h('select',{'aria-label':props.label,value:props.modelValue,onChange:event=>emit('update:modelValue',event.target.value)},props.options.map(option=>vue.h('option',{value:option.value},option.raw?option.label:useLocale().t(option.label))))})
 app.mount(root);return {app,root}
}
const query={dataset:'events',days:7,dimensions:[],measures:['events'],filters:[],sortBy:'events',descending:true,limit:1}
const report={id:'report-1',type:'explore',name:'Events report',version:1,query}
test('actual English alert form saves a pinned disabled rule, renders source failure and marks a breach read',async()=>{
 const calls=[];let state={rules:[],inbox:[]}
 globalThis.$fetch=async(url,options={})=>{
  calls.push({url,options})
  if(url==='/api/reports')return [report]
  if(options.method==='PUT'){assert.equal(options.body.spec.enabled,false);assert.equal(options.body.spec.reportVersion,1);state.rules=[{...options.body.spec,id:'rule-1',version:1,armed:false,observation:{at:'2026-11-22T00:00:00Z',status:'unavailable',value:null}}];return state.rules[0]}
  if(url.endsWith('/read')){state.inbox[0].readAt='2026-11-22T01:00:00Z';return {ok:true}}
  return structuredClone(state)
 }
 const {app,root}=mount();await flush();assert.ok(text(root).includes('Metric alerts'));assert.ok(text(root).includes('No alert rules yet.'));assert.ok(!/[\u0600-\u06ff]/.test(text(root)))
 const input=label=>nodes(root,el=>el.type==='input'&&el.props['aria-label']===label)[0]
 input('Alert name').props['onUpdate:modelValue']('Low events');await vue.nextTick()
 nodes(root,el=>el.type==='select'&&el.props['aria-label']==='Source report')[0].props.onChange({target:{value:report.id}})
 await vue.nextTick();await nodes(root,el=>el.type==='form')[0].props.onSubmit({preventDefault(){}});await flush()
 assert.ok(text(root).includes('Source unavailable'));assert.ok(!text(root).includes('Last successful value: 0'))
 state.inbox=[{id:'notice-1',reportName:'Events report',measure:'events',value:0,threshold:5,createdAt:'2026-11-22T00:00:00Z',readAt:null}]
 // Reload button only appears on error. Re-mount to read the inbox as a fresh visit.
 app.unmount();const second=mount();await flush()
 assert.ok(text(second.root).includes('Value 0 crossed the threshold of 5.'));await button(second.root,'Mark as read').props.onClick();await flush();assert.ok(text(second.root).includes('0 unread'));assert.ok(!/[\u0600-\u06ff]/.test(text(second.root)),text(second.root));second.app.unmount()
})
test('actual Persian empty state stays localized and no report cannot create a rule',async()=>{
 cookie.value='fa';states.clear();globalThis.$fetch=async url=>url==='/api/reports'?[]:{rules:[],inbox:[]}
 const {app,root}=mount();await flush();assert.ok(text(root).includes('هشدار شاخص‌ها'));assert.ok(text(root).includes('هنوز گزارش مناسب'));assert.equal(nodes(root,el=>el.type==='form').length,0);app.unmount()
})

test('editing a valid scientific threshold keeps the rule saveable',async()=>{
 cookie.value='en';states.clear();let saved
 const rule={name:'Tiny threshold',reportId:report.id,reportVersion:1,operator:'above',threshold:1e-7,intervalMinutes:5,enabled:false,id:'rule-2',version:1,armed:true,observation:null}
 globalThis.$fetch=async(url,options={})=>{if(url==='/api/reports')return [report];if(options.method==='PUT'){saved=options.body.spec;return rule}return {rules:[rule],inbox:[]}}
 const {app,root}=mount();await flush();assert.ok(text(root).includes('Above 0.0000001'),'tiny thresholds must not display as zero');await button(root,'Edit').props.onClick();await vue.nextTick()
 const save=button(root,'Save rule');assert.equal(save.props.disabled,false)
 await nodes(root,el=>el.type==='form')[0].props.onSubmit({preventDefault(){}});await flush();assert.equal(saved.threshold,1e-7);app.unmount()
})
