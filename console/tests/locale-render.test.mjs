import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as vue from 'vue'
import { renderToString } from 'vue/server-renderer'
import { loadSfc } from './helpers/renderSfc.mjs'
import { useLocale } from '../app/composables/useLocale.ts'
for(const key of ['ref','shallowRef','computed','watch','onMounted','onBeforeUnmount','nextTick','unref','useId'])globalThis[key]=vue[key]
globalThis.useLocale=useLocale
globalThis.useRoute=()=>({path:'/analytics/funnels',fullPath:'/analytics/funnels',meta:{title:'قیف رفتار'}})
globalThis.definePageMeta=()=>{}
let cookie=vue.ref('fa'),states=new Map()
globalThis.useCookie=()=>cookie
globalThis.useState=(key,initial)=>{if(!states.has(key))states.set(key,vue.ref(initial()));return states.get(key)}
function setup(language){cookie=vue.ref(language);states=new Map();return useLocale()}
function appFor(component,props,ui){
 const app=vue.createSSRApp(component,props);app.config.globalProperties.$t=ui.t
 app.component('NuxtLink',{props:['to'],setup:(props,{slots})=>()=>vue.h('a',{href:props.to},slots.default?.())})
 app.component('SearchableSelect',{props:['label'],setup:props=>()=>vue.h('button',props.label)})
 return app
}
const sidebar=await loadSfc('app/components/AppSidebar.vue')
const item=await loadSfc('app/components/SidebarItem.vue')
const settings=await loadSfc('app/pages/settings.vue')
test('the actual sidebar renders English menus, search labels and settings without changing route IDs',async()=>{
 const ui=setup('en');const app=appFor(sidebar,{expanded:true,sheetOpen:false},ui);app.component('SidebarItem',item)
 const html=await renderToString(app)
 assert.ok(html.includes('Overview'));assert.ok(html.includes('Behavior funnel'))
 assert.ok(html.includes('Search menu'));assert.ok(html.includes('href="/analytics/funnels"'))
 assert.ok(!/[\u0600-\u06ff]/.test(html), 'English sidebar must not retain Persian interface text')
})
test('settings render English immediately and return to Persian from the persisted choice',async()=>{
 const ui=setup('en');let html=await renderToString(appFor(settings,{},ui))
 assert.ok(html.includes('Interface language'));assert.ok(html.includes('Left to right'));assert.ok(html.includes('aria-checked="true"'))
 ui.setLanguage('fa');html=await renderToString(appFor(settings,{},ui))
 assert.ok(html.includes('زبان رابط کاربری'));assert.ok(html.includes('راست‌به‌چپ'));assert.equal(cookie.value,'fa')
})

const period=await loadSfc('app/components/AnalyticsPeriod.vue')
const select=await loadSfc('app/components/SearchableSelect.vue')
test('period labels retain spacing in both languages',async()=>{
 let ui=setup('en');let html=await renderToString(appFor(period,{modelValue:7},ui))
 assert.ok(html.includes('7 days'));assert.ok(html.includes('30 days'))
 ui=setup('fa');html=await renderToString(appFor(period,{modelValue:7},ui));assert.ok(html.includes('۷ روز'))
})
test('picker options distinguish supplied data names from interface labels',async()=>{
 const ui=setup('en')
 let html=await renderToString(appFor(select,{modelValue:'custom',options:[{value:'custom',label:'خرید قطعی',raw:true}],label:'Goal'},ui))
 assert.ok(html.includes('خرید قطعی'))
 html=await renderToString(appFor(select,{modelValue:'ui',options:[{value:'ui',label:'افزودن به سبد'}],label:'Event'},ui))
 assert.ok(!html.includes('افزودن به سبد'))
})

const reportsPage=await loadSfc('app/pages/reports.vue')
test('the Phase3 report builder starts in English using the same locale state',async()=>{
 const ui=setup('en'),app=appFor(reportsPage,{},ui);app.component('AnalyticsPeriod',period);const html=await renderToString(app)
 assert.ok(html.includes('Report builder'));assert.ok(html.includes('Report source'));assert.ok(html.includes('Saved reports'))
 assert.ok(!/[؀-ۿ]/.test(html),'Report builder interface has untranslated text')
})
