import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as vue from 'vue'
import {loadSfc} from './helpers/renderSfc.mjs'
import {useLocale} from '../app/composables/useLocale.ts'
for(const key of ['ref','computed','watch','onMounted','onBeforeUnmount','nextTick','unref','useId'])globalThis[key]=vue[key]
let cookie=vue.ref('en'),states=new Map()
globalThis.useCookie=()=>cookie;globalThis.useState=(key,initial)=>{if(!states.has(key))states.set(key,vue.ref(initial()));return states.get(key)}
globalThis.useLocale=useLocale;globalThis.definePageMeta=()=>{};globalThis.navigateTo=()=>{}
const page=await loadSfc('app/pages/reports-sql.vue',false)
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
 const app=renderer.createApp(page),root=node('root');app.config.globalProperties.$t=useLocale().t
 app.component('SearchableSelect',{props:['label','options','modelValue'],emits:['update:modelValue'],setup:(props,{emit})=>()=>vue.h('select',{'aria-label':props.label,value:props.modelValue,onChange:event=>emit('update:modelValue',event.target.value)},props.options.map(option=>vue.h('option',{value:option.value},option.raw?option.label:useLocale().t(option.label))))})
 app.component('NuxtLink',{props:['to'],setup:(props,{slots})=>()=>vue.h('a',{href:props.to},slots.default?.())});app.mount(root);return {app,root}
}
const connection={id:'pastil',name:'پاستیل؛ اتصال فقط‌خواندنی',schemas:['tarantula'],version:0,builtin:true,hasCredential:false}
const output={data:{columns:[{name:'amount',type:'number'}],rows:[['9007199254740993.1234567890']],truncated:false,truncatedCells:false},generatedAt:'2026-11-22T00:00:00Z'}
test('actual English SQL editor runs exact values, saves a definition and rejects late results after editing',async()=>{
 let release,count=0,saved
 globalThis.$fetch=async(url,options={})=>{
  if(url==='/api/sql/connections')return [connection]
  if(url==='/api/sql/queries'&&!options.method)return []
  if(url==='/api/sql/query'){if(++count===2)return new Promise(resolve=>{release=resolve});return output}
  if(url==='/api/sql/queries'&&options.method==='PUT'){saved=options.body;return {...saved,id:'a04d3bec-8a01-430c-b8cf-f9d774928da6',version:1,history:[]}}
  throw Error('Unexpected URL '+url)
 }
 const {app,root}=mount();await flush();assert.ok(text(root).includes('SQL workspace'));assert.ok(!/[\u0600-\u06ff]/.test(text(root)))
 await button(root,'Run query').props.onClick();await flush();assert.ok(text(root).includes('9007199254740993.1234567890'))
 const name=nodes(root,el=>el.type==='input'&&el.props['aria-label']==='Query name')[0];name.props['onUpdate:modelValue']('Approved vendors');await vue.nextTick();await button(root,'Save query').props.onClick();await flush();assert.equal(saved.spec.connectionId,'pastil');assert.equal(saved.spec.connectionString,undefined)
 const pending=button(root,'Run query').props.onClick();await flush();const editor=nodes(root,el=>el.type==='textarea'&&el.props['aria-label']==='SQL statement')[0];editor.props['onUpdate:modelValue']('SELECT 2');await vue.nextTick();assert.ok(!text(root).includes('9007199254740993.1234567890'));release(output);await pending;await flush();assert.ok(!text(root).includes('9007199254740993.1234567890'));app.unmount()
})
test('source unavailability stays an error rather than a zero-row report; Persian workspace is localized',async()=>{
 cookie.value='fa';states.clear()
 globalThis.$fetch=async(url)=>{if(url==='/api/sql/connections')return [connection];if(url==='/api/sql/queries')return [];throw {statusCode:503,data:{statusMessage:'sql_api_not_loaded'}}}
 const {app,root}=mount();await flush();assert.ok(text(root).includes('محیط SQL'));await button(root,'اجرای پرسش').props.onClick();await flush();assert.ok(text(root).includes('نسخهٔ API'));assert.ok(!text(root).includes('پرسش نتیجه‌ای نداشت.'));app.unmount()
})

test('pending saves cannot switch the editor to another saved query or delete the wrong document',async()=>{
 cookie.value='en';states.clear();let release,deleted
 const a={id:'a04d3bec-8a01-430c-b8cf-f9d774928da6',name:'A',version:1,history:[],spec:{connectionId:'pastil',sql:'SELECT 1',parameters:[],limit:100}}
 const b={...a,id:'b04d3bec-8a01-430c-b8cf-f9d774928da6',name:'B',spec:{...a.spec,sql:'SELECT 2'}}
 globalThis.$fetch=async(url,options={})=>{
  if(url==='/api/sql/connections')return [connection]
  if(url==='/api/sql/queries'&&!options.method)return [a,b]
  if(options.method==='PUT')return new Promise(resolve=>{release=()=>resolve({...a,...options.body,id:a.id,version:2})})
  if(options.method==='DELETE'){deleted=url;return {ok:true}}
  throw Error('Unexpected URL '+url)
 }
 const {app,root}=mount();await flush()
 const select=()=>nodes(root,el=>el.type==='select'&&el.props['aria-label']==='Select query')[0]
 select().props.onChange({target:{value:a.id}});await vue.nextTick()
 const editor=nodes(root,el=>el.type==='textarea')[0];editor.props['onUpdate:modelValue']('SELECT 10');await vue.nextTick()
 const pending=button(root,'Save query').props.onClick();await flush();select().props.onChange({target:{value:b.id}});await vue.nextTick();assert.equal(select().props.value,a.id)
 release();await pending;await flush();select().props.onChange({target:{value:b.id}});await vue.nextTick()
 await nodes(root,el=>el.type==='button'&&el.props['aria-label']==='Delete query')[0].props.onClick();await flush();assert.ok(deleted.endsWith(b.id));app.unmount()
})
