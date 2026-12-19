<template>
 <main class="bi-page bi-workspace"><div v-show="!viewed" class="page-head"><div><h2>{{ c('title') }}</h2><p v-if="workspace.data.value" class="bi-hint">{{ c(workspace.data.value.role) }}</p></div><button class="secondary" :disabled="busy" @click="reload"><RefreshCw :size="16"/>{{ c('reload') }}</button></div>
  <p v-if="workspace.failure.value||failure" class="error" role="alert">{{ workspace.failure.value||failure }}</p><p v-if="workspace.message.value" role="status">{{ workspace.message.value }}</p><p v-if="workspace.loading.value&&!workspace.data.value" class="bi-empty">{{ c('loading') }}</p>
  <template v-if="workspace.data.value"><nav v-show="!viewed" class="bi-tabs" role="tablist" :aria-label="c('title')"><button v-for="item in tabs" :key="item.id" :id="'bi-tab-'+item.id" type="button" role="tab" :aria-selected="tab===item.id" :tabindex="tab===item.id?0:-1" @keydown="tabKey($event,item.id)" :aria-controls="'bi-panel-'+tab" @click="switchTab(item.id)"><component :is="item.icon" :size="16"/>{{ c(item.id) }}</button></nav>
   <div v-show="!viewed" :id="'bi-panel-'+tab" role="tabpanel" :aria-labelledby="'bi-tab-'+tab" :aria-busy="busy">
    <BiLibrary v-if="tab==='library'" :workspace="workspace.data.value" :busy="busy" :commit="workspace.mutate" @view="view" @inspect="inspect"/>
    <BiModelEditor v-else-if="tab==='models'" :key="editorKey" :workspace="workspace.data.value" :catalog="catalog" :busy="busy" :initial-id="initialId" :seed="seed" :commit="workspace.mutate" @dirty="dirty=$event"/>
    <BiDashboardEditor v-else-if="tab==='dashboard'" :key="editorKey" :workspace="workspace.data.value" :busy="busy" :initial-id="initialId" @changed="workspace.load" @view="view" @dirty="dirty=$event"/>
    <BiSources v-else-if="tab==='sources'" :workspace="workspace.data.value" :busy="busy" :commit="workspace.mutate"/>
    <BiTools v-else :key="tab" :workspace="workspace.data.value" :tab="tab as 'sharing'|'subscriptions'|'access'|'audit'|'assistant'" :busy="busy" :commit="workspace.mutate" @seed="loadSeed"/>
   </div>
   <section v-if="inspected&&!viewed" class="card bi-stack bi-subsection"><div class="section-head"><h3>{{ c(inspected.mode) }} · {{ inspected.item.name }}</h3><button class="icon-button" :aria-label="c('close')" @click="inspected=null"><X :size="17"/></button></div><template v-if="inspected.mode==='lineage'"><ul class="bi-list"><li v-for="node in lineage" :key="node.id"><GitBranch :size="16"/><span>{{ lineageName(node) }} <small class="bi-code">{{ node.id }}</small></span></li></ul></template><template v-else><p v-if="!revisions.length" class="bi-hint">{{ c('empty') }}</p><ul class="bi-list"><li v-for="revision in revisions" :key="revision.version"><span class="bi-grow">{{ c('version') }} {{ nf.format(revision.version) }} · {{ revision.name }}</span><button v-if="inspected.item.kind==='model'&&revision.spec" class="secondary" @click="restore(revision)">{{ c('restore') }}</button></li></ul></template></section>
   <section v-if="viewed" class="bi-view bi-stack" aria-labelledby="bi-view-title" :aria-busy="running">
    <header class="bi-view-header">
     <button ref="viewBack" type="button" class="secondary bi-view-back" @click="closeView"><ArrowLeft :size="16" aria-hidden="true"/>{{ language==='fa'?'بازگشت به فضای گزارش‌ها':'Back to reporting workspace' }}</button>
     <h2 id="bi-view-title" dir="auto">{{ viewed.name }}</h2>
     <button v-if="!board" type="button" class="secondary" :disabled="running" @click="runView"><RefreshCw :size="15" aria-hidden="true"/>{{ c('reload') }}</button>
    </header>
    <div v-if="board" class="bi-view-filters">
     <nav v-if="board.tabs?.length" class="bi-view-tabs" :aria-label="c('allTabs')">
      <button type="button" :aria-pressed="selectedTab===''" @click="selectedTab=''">{{ c('allTabs') }}</button>
      <button v-for="item in board.tabs" :key="item.id" type="button" :aria-pressed="selectedTab===item.id" @click="selectedTab=item.id">{{ item.label }}</button>
     </nav>
     <form class="bi-view-filter-form" @submit.prevent="runView">
      <label>{{ c('days') }}<SearchableSelect :model-value="String(days)" :options="periods" :label="c('days')" :searchable="false" @update:model-value="value=>days=Number(value) as 7|30|90"/></label>
      <label v-for="parameter in board.parameters" :key="parameter.id">{{ parameter.label }}<input v-model="parameters[parameter.id]" :type="parameter.type==='date'?'date':'text'" :inputmode="parameter.type==='number'?'decimal':'text'" maxlength="200"/></label>
      <button type="submit" class="primary" :disabled="running"><Play :size="15" aria-hidden="true"/>{{ language==='fa'?'اعمال فیلترها':'Apply filters' }}</button>
     </form>
     <p v-if="board.cards.some(card=>card.kind==='sql')" class="bi-hint">{{ language==='fa'?'کارت‌های SQL از پارامترهای ذخیره‌شدهٔ خودشان استفاده می‌کنند.':'SQL cards use their saved parameters.' }}</p>
    </div>
    <p v-if="running" class="bi-view-state bi-hint" role="status">{{ c('loading') }}</p>
    <p v-else-if="stale" class="bi-view-state bi-hint" role="status">{{ language==='fa'?'برای به‌روزرسانی نتایج، فیلترها را اعمال کنید.':'Apply your filters to refresh the results.' }}</p>
    <BiViewer v-if="result&&!stale" :result="result" :options="appliedOptions" :query="viewQuery" :busy="running" :columns="board?.columns"/>
   </section>
  </template>
 </main>
</template>
<script setup lang="ts">
import { reportFieldName } from '~~/shared/presentation/values'
function lineageName(node:{id:string;label:string}){return reportFieldName(node.id.replace(/^[^:]+:/,''),node.label,language.value)}

const confirmDiscard = useDiscardChanges()
import {ArrowLeft,FolderOpen,Network,Database,Share2,Mail,ShieldCheck,History,Sparkles,LayoutDashboard,RefreshCw,X,GitBranch,Play} from 'lucide-vue-next'
import type {ExploreDataset,ExploreQuery} from '../../shared/reports/exploration'
import type {BiContent,BiModelSpec} from '../../shared/bi/types'
import type {DashboardSpec} from '../../shared/dashboards/definition'
import type {BiRunResult} from '../../server/utils/biExecution'
import '~/assets/css/bi.css'
definePageMeta({title:'فضای کار گزارش‌ها'})
const {c,error,nf,language}=useBiCopy(),workspace=useBiWorkspace(),route=useRoute(),tab=ref('library'),dirty=ref(false),initialId=ref(''),editorKey=ref(0),seed=shallowRef<BiModelSpec|undefined>(),catalog=shallowRef<ExploreDataset[]>([]),failure=ref(''),running=ref(false),busy=computed(()=>workspace.loading.value||workspace.saving.value),viewed=shallowRef<BiContent|null>(null),result=shallowRef<BiRunResult|null>(null),board=shallowRef<DashboardSpec|null>(null),days=ref<7|30|90>(7),selectedTab=ref(''),parameters=ref<Record<string,string>>({}),appliedOptions=shallowRef<Record<string,unknown>>({}),viewQuery=shallowRef<ExploreQuery|undefined>(),applied=ref(''),inspected=shallowRef<{item:BiContent;mode:'history'|'lineage'}|null>(null),revisions=shallowRef<{version:number;name:string;spec?:BiModelSpec}[]>([]),lineage=shallowRef<{id:string;label:string}[]>([])
const allTabs=[{id:'library',icon:FolderOpen},{id:'models',icon:Network},{id:'dashboard',icon:LayoutDashboard},{id:'sources',icon:Database},{id:'sharing',icon:Share2},{id:'subscriptions',icon:Mail},{id:'access',icon:ShieldCheck},{id:'audit',icon:History},{id:'assistant',icon:Sparkles}] as const,tabs=computed(()=>allTabs.filter(item=>workspace.data.value?.role==='owner'||(['library','subscriptions'].includes(item.id)||workspace.data.value?.role==='analyst'&&['models','dashboard','assistant'].includes(item.id)))),periods=computed(()=>[7,30,90].map(value=>({value:String(value),label:nf.format(value)+' '+c('days'),raw:true}))),viewOptions=computed(()=>board.value?{days:days.value,tab:selectedTab.value,parameters:parameters.value}:{}),stale=computed(()=>!!result.value&&applied.value!==JSON.stringify(viewOptions.value))
let initializingView=false
const viewBack=ref<HTMLButtonElement|null>(null)
let viewOrigin:HTMLElement|null=null
let request=0,controller:AbortController|undefined,inspectController:AbortController|undefined,disposed=false
async function switchTab(value:string){if(value===tab.value)return;if(dirty.value&&!(await confirmDiscard()))return;dirty.value=false;tab.value=value;seed.value=undefined;initialId.value='';editorKey.value++}
async function tabKey(event:KeyboardEvent,current:string){if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const index=tabs.value.findIndex(item=>item.id===current),step=(event.key==='ArrowRight'?1:-1)*(language.value==='fa'?-1:1),next=event.key==='Home'?0:event.key==='End'?tabs.value.length-1:(index+step+tabs.value.length)%tabs.value.length,value=tabs.value[next]?.id;if(value){await switchTab(value);if(tab.value===value)void nextTick(()=>document.getElementById('bi-tab-'+value)?.focus())}}
async function loadSeed(value:BiModelSpec){await switchTab('models');if(tab.value!=='models')return false;seed.value=value;editorKey.value++;return true}
async function reload(){if(dirty.value&&!(await confirmDiscard()))return;await workspace.load()}
async function view(item:BiContent){initializingView=true;controller?.abort();controller=new AbortController();const id=++request;viewed.value=item;result.value=null;board.value=null;viewQuery.value=undefined;failure.value='';running.value=true;try{const definition=await $fetch<{spec?:DashboardSpec;query?:ExploreQuery}>('/api/bi/definition',{query:{kind:item.kind,id:item.id},signal:controller.signal});if(id!==request||disposed)return;board.value=definition.spec??null;viewQuery.value=definition.query;days.value=definition.spec?.days??7;parameters.value=Object.fromEntries((definition.spec?.parameters??[]).map(parameter=>[parameter.id,parameter.defaultValue]));selectedTab.value='';running.value=false;await nextTick();if(id===request&&!disposed){initializingView=false;await runView()}}catch(reason){if(id===request&&!disposed)failure.value=error(reason)}finally{if(id===request){running.value=false;initializingView=false}}}
async function runView(){if(!viewed.value)return;controller?.abort();controller=new AbortController();const id=++request,item=viewed.value,options=JSON.parse(JSON.stringify(viewOptions.value)) as Record<string,unknown>;running.value=true;failure.value='';result.value=null;try{const value=await $fetch<BiRunResult>('/api/bi/run',{method:'POST',body:{kind:item.kind,id:item.id,...options},signal:controller.signal});if(id===request&&!disposed){result.value=value;appliedOptions.value=options;applied.value=JSON.stringify(options)}}catch(reason){if(id===request&&!disposed)failure.value=error(reason)}finally{if(id===request)running.value=false}}
function closeView(){initializingView=false;request++;controller?.abort();running.value=false;viewed.value=null;result.value=null;board.value=null;void nextTick(()=>viewOrigin?.focus())}
watch(viewed,(value,previous)=>{
 if(value&&!previous){
  viewOrigin=document.activeElement instanceof HTMLElement?document.activeElement:null
  void nextTick(()=>viewBack.value?.focus())
 }
})
watch(()=>JSON.stringify(viewOptions.value),()=>{if(running.value&&!initializingView){request++;controller?.abort();running.value=false}})
async function inspect(item:BiContent,mode:'history'|'lineage'){inspectController?.abort();inspectController=new AbortController();const current={item,mode};inspected.value=current;revisions.value=[];lineage.value=[];try{const value=await $fetch<{revisions?:typeof revisions.value;nodes?:typeof lineage.value}>('/api/bi/'+mode,{query:{kind:item.kind,id:item.id},signal:inspectController.signal});if(inspected.value!==current||disposed)return;revisions.value=value.revisions??[];lineage.value=value.nodes??[]}catch(reason){if(!disposed)failure.value=error(reason)}}
async function restore(revision:{spec?:BiModelSpec}){if(!revision.spec||!inspected.value)return;const modelId=inspected.value.item.id;if(await loadSeed(revision.spec))initialId.value=modelId}
watch(()=>route.fullPath,async()=>{if(!workspace.data.value)return;const model=typeof route.query.model==='string'?route.query.model:'';const dashboard=typeof route.query.dashboard==='string'?route.query.dashboard:'';if(model&&workspace.data.value.models.some(item=>item.id===model)){await switchTab('models');if(tab.value==='models'){initialId.value=model;editorKey.value++}}else if(dashboard&&workspace.data.value.role!=='viewer'){await switchTab('dashboard');if(tab.value==='dashboard'){initialId.value=dashboard;editorKey.value++}}else if(typeof route.query.tab==='string'&&tabs.value.some(item=>item.id===route.query.tab))await switchTab(route.query.tab)})
onBeforeRouteLeave(async()=>!dirty.value||await confirmDiscard('leave'))
onMounted(async()=>{await workspace.load();try{const value=await $fetch<ExploreDataset[]>('/api/reports/catalog');if(!disposed)catalog.value=value}catch(reason){failure.value=error(reason)}if(typeof route.query.tab==='string'&&tabs.value.some(item=>item.id===route.query.tab))tab.value=route.query.tab;const model=typeof route.query.model==='string'?route.query.model:'';if(model&&workspace.data.value?.models.some(item=>item.id===model)){tab.value='models';initialId.value=model}const dashboard=typeof route.query.dashboard==='string'?route.query.dashboard:'';if(dashboard&&workspace.data.value?.role!=='viewer'){tab.value='dashboard';initialId.value=dashboard}})
onBeforeUnmount(()=>{disposed=true;request++;controller?.abort();inspectController?.abort()})
</script>
