<template>
 <div class="behavior-page dashboards-page">
  <header class="intro">
   <div>
    <h2>{{ active?.name || (editing ? ui.t('داشبورد جدید') : copy('داشبوردها', 'Dashboards')) }}</h2>
    <p v-if="!active && !editing" class="sub">{{ ui.t('تحلیل‌های ذخیره‌شده را با یک بازهٔ مشترک کنار هم ببینید.') }}</p>
   </div>
   <button v-if="active || editing" class="secondary" type="button" :disabled="saving" @click="browse">
    <PanelsTopLeft :size="16" aria-hidden="true" />{{ copy('همهٔ داشبوردها', 'All dashboards') }}
   </button>
   <button v-else class="primary" type="button" @click="newBoard"><Plus :size="16" aria-hidden="true" />{{ ui.t('داشبورد جدید') }}</button>
  </header>
  <p v-if="listError" class="card error" role="alert">{{ ui.t(listError) }} <button class="secondary" type="button" @click="load">{{ ui.t('تلاش دوباره') }}</button></p>
  <section v-if="!active && !editing" class="card saved-boards">
   <div class="section-head">
    <h3><PanelsTopLeft :size="17" aria-hidden="true" />{{ ui.t('داشبوردهای ذخیره‌شده') }}</h3>
    <label v-if="boards.length" class="board-search">
     <Search :size="16" aria-hidden="true" />
     <input v-model="search" type="search" :aria-label="copy('جست‌وجوی داشبورد', 'Find a dashboard')" :placeholder="copy('جست‌وجوی داشبورد', 'Find a dashboard')" />
    </label>
   </div>
   <p v-if="loadingList" class="empty" role="status">{{ ui.t('در حال دریافت داشبوردها…') }}</p>
   <p v-else-if="!listError && !matchingBoards.length" class="empty">
    {{ boards.length ? copy('داشبوردی با این نام پیدا نشد.', 'No matching dashboards.') : copy('هنوز داشبوردی ذخیره نشده است.', 'No dashboards have been saved yet.') }}
   </p>
   <template v-if="!loadingList && matchingBoards.length">
    <ul class="board-list">
     <li v-for="board in pageRows" :key="board.id">
      <button type="button" class="board-open" @click="open(board)">
       <PanelsTopLeft :size="18" aria-hidden="true" />
       <span>
        <strong dir="auto">{{ board.name }}</strong>
        <small>{{ ui.t('{0} کارت',[nf.format(board.spec.cards.length)]) }} · {{ ui.t('نسخهٔ {0}',[nf.format(board.version)]) }}</small>
       </span>
      </button>
      <button class="icon-button delete" type="button" :disabled="!!deleting" :aria-label="ui.t('حذف داشبورد {0}',[board.name])" @click="remove(board)"><Trash2 :size="16" aria-hidden="true" /></button>
     </li>
    </ul>
    <ReportPagination :total="matchingBoards.length" :page="page" :page-size="pageSize" @update:page="setPage" />
   </template>
  </section>
  <section v-if="editing" class="card dashboard-editor" :aria-label="ui.t('تنظیم داشبورد')">
   <div class="section-head"><h3><SlidersHorizontal :size="17" aria-hidden="true" />{{ ui.t(active?'ویرایش داشبورد':'تنظیم داشبورد') }}</h3><button v-if="active" class="secondary" type="button" :disabled="saving" @click="cancelEdit">{{ ui.t('بازگشت به نمایش') }}</button></div>
   <div class="controls"><label class="name"><span>{{ ui.t('نام داشبورد') }}</span><input v-model="name" maxlength="60" :aria-label="ui.t('نام داشبورد')" :disabled="saving" /></label><label><span>{{ ui.t('بازهٔ پیش‌فرض') }}</span><SearchableSelect :model-value="String(form.days)" :options="periodOptions" :label="ui.t('بازهٔ پیش‌فرض')" :searchable="false" :disabled="saving" @update:model-value="value=>form.days=Number(value) as 7|30|90" /></label><label><span>{{ ui.t('ستون در دسکتاپ') }}</span><SearchableSelect :model-value="String(form.columns)" :options="columnOptions" :label="ui.t('ستون در دسکتاپ')" :searchable="false" :disabled="saving" @update:model-value="value=>form.columns=Number(value) as 1|2|3" /></label></div>
   <p class="hint">{{ ui.t('در موبایل کارت‌ها یک‌ستونه‌اند. بازهٔ مشترک، تعریف اصلی تحلیل‌ها را تغییر نمی‌دهد.') }}</p>
   <div class="add-row"><SearchableSelect v-model="selectedReport" :options="reportOptions" :label="ui.t('تحلیل ذخیره‌شده')" :disabled="saving||!reports.length" /><button class="secondary" type="button" :disabled="saving||!selectedReport||form.cards.length>=12" @click="addCard"><Plus :size="15" aria-hidden="true" />{{ ui.t('افزودن کارت') }}</button></div>
   <p v-if="!reports.length&&!loadingList" class="hint">{{ ui.t('ابتدا یک تحلیل سفارشی ذخیره کنید تا بتوانید آن را به داشبورد اضافه کنید.') }} <NuxtLink to="/reports/explore" class="inline-link">{{ ui.t('ساخت تحلیل سفارشی') }}</NuxtLink></p>
   <ol class="editor-cards"><li v-for="(card,index) in form.cards" :key="card.id"><div class="card-fields"><label><span>{{ ui.t('عنوان کارت') }}</span><input v-model.trim="card.title" maxlength="60" :aria-label="ui.t('عنوان کارت')" :disabled="saving" /></label><small>{{ reportName(card.reportId) }}</small></div><div class="card-actions"><button class="icon-button" type="button" :disabled="saving||index===0" :aria-label="ui.t('انتقال {0} به بالا',[card.title])" @click="move(index,-1)"><ArrowUp :size="16" aria-hidden="true" /></button><button class="icon-button" type="button" :disabled="saving||index===form.cards.length-1" :aria-label="ui.t('انتقال {0} به پایین',[card.title])" @click="move(index,1)"><ArrowDown :size="16" aria-hidden="true" /></button><button class="icon-button delete" type="button" :disabled="saving" :aria-label="ui.t('حذف کارت {0}',[card.title])" @click="form.cards.splice(index,1)"><X :size="16" aria-hidden="true" /></button></div></li></ol>
   <p v-if="saveError" class="error" role="alert">{{ ui.t(saveError) }}</p><div class="actions"><button class="primary" type="button" :disabled="saving||!valid" @click="save"><Save :size="16" aria-hidden="true" />{{ ui.t(saving?'در حال ذخیره…':'ذخیره و نمایش') }}</button><span class="hint">{{ ui.t('حداکثر ۱۲ کارت در هر داشبورد؛ اجرای هم‌زمان حداکثر دو گزارش.') }}</span></div>
  </section>
  <section v-if="active&&!editing" class="dashboard-view" :aria-label="active.name">
   <header class="card dashboard-toolbar">
    <div class="view-actions">
     <label class="period-control">
      <span>{{ ui.t('بازهٔ مشترک') }}</span>
      <SearchableSelect :model-value="String(viewDays)" :options="periodOptions" :label="ui.t('بازهٔ مشترک')" :searchable="false" @update:model-value="changePeriod" />
     </label>
     <button class="secondary" type="button" :disabled="loading || saving" @click="run"><RefreshCw :size="15" aria-hidden="true" />{{ ui.t('دریافت دوباره') }}</button>
     <NuxtLink v-if="active.spec.tabs?.length || active.spec.parameters?.length" class="secondary" :to="{ path: '/bi', query: { dashboard: active.id } }"><Pencil :size="15" aria-hidden="true" />{{ ui.t('ویرایش داشبورد') }}</NuxtLink>
     <button v-else class="secondary" type="button" :disabled="saving" @click="edit"><Pencil :size="15" aria-hidden="true" />{{ ui.t('ویرایش داشبورد') }}</button>
    </div>
    <p v-if="result" class="hint">{{ ui.t('آخرین دریافت: {0}',[ui.formatDate(new Date(result.generatedAt),{hour:'2-digit',minute:'2-digit'})]) }}</p>
   </header>
   <div v-if="active.spec.tabs?.length" class="dashboard-tabs" role="group" :aria-label="copy('بخش‌های داشبورد', 'Dashboard sections')">
    <button type="button" :aria-pressed="!viewTab" @click="viewTab = ''">{{ copy('همهٔ کارت‌ها', 'All cards') }}</button>
    <button v-for="item in active.spec.tabs" :key="item.id" type="button" :aria-pressed="viewTab === item.id" @click="viewTab = item.id">{{ item.label }}</button>
   </div>
   <p v-if="loading" class="card empty" role="status">{{ ui.t('در حال دریافت کارت‌های داشبورد…') }}</p>
   <p v-if="resultError" class="card error" role="alert">{{ ui.t(resultError) }}</p>
   <template v-if="result">
    <div v-if="shownCards.length" class="dashboard-grid" :style="{'--dashboard-columns':result.columns,'--dashboard-medium-columns':Math.min(result.columns,2)}">
     <DashboardResultCard v-for="card in shownCards" :key="card.id" :result="card" />
    </div>
    <p v-else class="card empty">{{ copy('در این بخش کارتی وجود ندارد.', 'There are no cards in this section.') }}</p>
   </template>
  </section>
  <p v-if="status" class="hint" role="status">{{ ui.t(status) }}</p>
 </div>
</template>
<script setup lang="ts">
import {ArrowDown,ArrowUp,PanelsTopLeft,Pencil,Plus,RefreshCw,Save,Search,SlidersHorizontal,Trash2,X} from 'lucide-vue-next'
import {dashboardName,defaultDashboardSpec,parseDashboardSpec,type DashboardSpec,type SavedDashboard,type DashboardResult} from '../../shared/dashboards/definition'
import type {ExploreQuery,Visualization} from '../../shared/reports/exploration'
import '~/assets/css/behavior.css'
interface SavedReport {id:string;name:string;query:ExploreQuery;visualization:Visualization}
definePageMeta({title:'داشبوردساز'})
const ui=useLocale(),nf=ui.numberFormatter(),boards=ref<SavedDashboard[]>([]),reports=ref<SavedReport[]>([]),active=ref<SavedDashboard|null>(null),editing=ref(false),name=ref(''),form=ref<DashboardSpec>(defaultDashboardSpec()),selectedReport=ref('')
const loadingList=ref(true),listError=ref(''),saving=ref(false),saveError=ref(''),deleting=ref(''),status=ref(''),viewDays=ref<7|30|90>(7),result=shallowRef<DashboardResult|null>(null),loading=ref(false),resultError=ref('')
const copy = (fa: string, en: string) => ui.language.value === 'fa' ? fa : en
const search = ref('')
const normalize = (text: string) => text.trim().normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLowerCase()
const matchingBoards = computed(() => boards.value.filter(board => normalize(board.name).includes(normalize(search.value))))
const { page, pageSize, pageRows, setPage } = useReportPagination(matchingBoards, 9)
const viewTab = ref('')
const shownCards = computed(() => (result.value?.cards ?? []).filter(card => !viewTab.value || card.tabId === viewTab.value))
const valid=computed(()=>dashboardName(name.value.trim())&&!!parseDashboardSpec(form.value)),reportOptions=computed(()=>reports.value.map(row=>({value:row.id,label:row.name,raw:true})))
const periodOptions=computed(()=>[7,30,90].map(value=>({value:String(value),label:ui.t('{0} روز',[nf.format(value)]),raw:true}))),columnOptions=computed(()=>[1,2,3].map(value=>({value:String(value),label:nf.format(value),raw:true})))
const reportName=(id:string)=>reports.value.find(row=>row.id===id)?.name??ui.t('تحلیل حذف‌شده')
let disposed=false,request=0,controller:AbortController|undefined
function invalidate(){request++;controller?.abort();result.value=null;loading.value=false;resultError.value=''}
async function auth(reason:unknown){if((reason as {statusCode?:number}).statusCode===401)await navigateTo('/login')}
async function load(){loadingList.value=true;listError.value='';try{const [saved,analyses]=await Promise.all([$fetch<SavedDashboard[]>('/api/dashboards'),$fetch<SavedReport[]>('/api/reports',{query:{type:'explore'}})]);boards.value=saved;reports.value=analyses;selectedReport.value=analyses[0]?.id??''}catch(reason){await auth(reason);listError.value='دریافت داشبوردها یا تحلیل‌ها انجام نشد.'}finally{loadingList.value=false}}
function newBoard(){if(saving.value)return;invalidate();active.value=null;viewTab.value='';editing.value=true;name.value='';form.value=defaultDashboardSpec();saveError.value='';status.value=''}
function addCard(){const report=reports.value.find(row=>row.id===selectedReport.value);if(!report||form.value.cards.length>=12||saving.value)return;form.value.cards.push({id:crypto.randomUUID(),reportId:report.id,title:report.name})}
function move(index:number,delta:number){const target=index+delta;if(saving.value||target<0||target>=form.value.cards.length)return;const cards=[...form.value.cards];[cards[index],cards[target]]=[cards[target]!,cards[index]!];form.value.cards=cards}
function browse(){if(saving.value)return;invalidate();active.value=null;editing.value=false;status.value=''}
function open(board:SavedDashboard){if(saving.value)return;active.value=board;viewDays.value=board.spec.days;viewTab.value='';editing.value=false;status.value='';void run()}
function edit(){if(!active.value)return;invalidate();name.value=active.value.name;form.value=parseDashboardSpec(active.value.spec)!;editing.value=true;saveError.value=''}
async function cancelEdit(){editing.value=false;await run()}
function changePeriod(value:string){viewDays.value=Number(value) as 7|30|90;void run()}
async function run(){if(disposed||!active.value)return;invalidate();const id=request,board=active.value;controller=new AbortController();loading.value=true;try{const data=await $fetch<DashboardResult>(`/api/dashboards/${board.id}/results`,{query:{days:viewDays.value},signal:controller.signal});if(id===request)result.value=data}catch(reason){if(id!==request)return;await auth(reason);resultError.value='دریافت داشبورد انجام نشد. دوباره تلاش کنید.'}finally{if(id===request)loading.value=false}}
async function save(){
 const spec=parseDashboardSpec(form.value);if(!spec||!valid.value||saving.value)return
 saving.value=true;saveError.value='';status.value='';const current=active.value
 try{const board=await $fetch<SavedDashboard>(current?`/api/dashboards/${current.id}`:'/api/dashboards',{method:current?'PUT':'POST',body:{name:name.value.trim(),spec,...(current?{expectedVersion:current.version}:{})}});if(disposed)return;boards.value=current?boards.value.map(row=>row.id===board.id?board:row):[...boards.value,board];active.value=board;viewDays.value=board.spec.days;editing.value=false;status.value='داشبورد ذخیره شد.';await run()}
 catch(reason){if(disposed)return;await auth(reason);const code=(reason as {data?:{statusMessage?:string}}).data?.statusMessage;saveError.value=code==='dashboard_version_conflict'?'این داشبورد توسط ادمین دیگری تغییر کرده است. فهرست را تازه و دوباره باز کنید.':code==='dashboard_report_missing'?'یکی از تحلیل‌ها حذف شده است؛ آن کارت را حذف و تحلیل معتبر اضافه کنید.':(reason as {statusCode?:number}).statusCode===409?'نام داشبورد تکراری است یا سقف ۲۰ داشبورد پر شده است.':'ذخیرهٔ داشبورد انجام نشد.';if(code==='dashboard_version_conflict')await load()}
 finally{saving.value=false}
}
async function remove(board:SavedDashboard){if(!window.confirm(ui.t('داشبورد «{0}» حذف شود؟',[board.name])))return;deleting.value=board.id;listError.value='';try{await $fetch(`/api/dashboards/${board.id}`,{method:'DELETE'});boards.value=boards.value.filter(row=>row.id!==board.id);if(active.value?.id===board.id)browse();status.value='داشبورد حذف شد.'}catch(reason){await auth(reason);listError.value='حذف داشبورد انجام نشد.'}finally{deleting.value=''}}
onMounted(load);onBeforeUnmount(()=>{disposed=true;invalidate()})
</script>
<style scoped>
.dashboards-page { max-inline-size: 1440px; }
.dashboards-page .intro { padding-block-end: 14px; border-block-end: 1px solid var(--separator); }
.dashboards-page .intro h2 { font-size: var(--t-large-title); font-weight: 650; overflow-wrap: anywhere; }
.saved-boards, .dashboard-view { display: grid; gap: 16px; }
.board-search { display: flex; align-items: center; gap: 8px; max-inline-size: 100%; color: var(--label-2); }
.board-search input { inline-size: min(52vw, 240px); min-block-size: 44px; }
.board-list, .editor-cards { list-style: none; padding: 0; }
.board-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 235px), 1fr)); gap: 10px; margin: 0; }
.board-list li { display: flex; align-items: center; min-inline-size: 0; padding-inline-end: 6px; border: 1px solid var(--separator); border-radius: 10px; }
.board-list li:hover, .board-list li:focus-within { border-color: var(--tint); }
.board-open { display: flex; align-items: center; gap: 11px; text-align: start; min-inline-size: 0; flex: 1; padding: 12px; min-block-size: 68px; }
.board-open svg { flex-shrink: 0; color: var(--tint-text); }
.board-open strong, .board-open small { display: block; overflow-wrap: anywhere; }
.board-open strong { font-size: 13px; font-weight: 600; }
.board-open small { margin-block-start: 4px; font-size: 11px; color: var(--label-2); }
.dashboard-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 7px 14px; }
.dashboard-toolbar .hint { margin: 0; }
.period-control { display: flex; align-items: center; gap: 8px; font-size: var(--t-footnote); color: var(--label-2); }
.period-control > :last-child { min-inline-size: 112px; }
.dashboard-tabs { display: flex; gap: 4px; overflow-x: auto; padding-inline: 3px; border-block-end: 1px solid var(--separator); }
.dashboard-tabs button { min-block-size: 44px; padding-inline: 12px; white-space: nowrap; border-block-end: 2px solid transparent; color: var(--label-2); }
.dashboard-tabs button:hover { color: var(--label); }
.dashboard-tabs button[aria-pressed=true] { color: var(--tint-text); border-block-end-color: var(--tint); }
.dashboard-tabs button:focus-visible { outline-offset: -2px; }
.dashboard-grid { display: grid; grid-template-columns: repeat(var(--dashboard-columns, 2), minmax(0, 1fr)); gap: 14px; }
.controls { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 14px; margin-block-start: 20px; }
.controls label, .card-fields label { display: grid; gap: 8px; font-size: 12px; color: var(--label-2); }
.controls input, .card-fields input { inline-size: 100%; min-block-size: 44px; }
.add-row { display: flex; gap: 10px; align-items: center; margin-block: 20px 8px; }
.add-row > :first-child { flex: 1; min-inline-size: 0; }
.actions, .view-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.actions button, .secondary, .primary { min-block-size: 44px; }
.icon-button { display: grid; place-items: center; inline-size: 44px; block-size: 44px; flex-shrink: 0; border-radius: 9px; color: var(--label-2); }
.icon-button:hover { background: var(--surface-2); color: var(--tint-text); }
.delete:hover { color: var(--bad); }
.inline-link { color: var(--tint-text); text-decoration: underline; text-underline-offset: 4px; }
.editor-cards { margin: 12px 0 20px; }
.editor-cards li { display: flex; align-items: center; gap: 14px; padding-block: 14px; border-block-start: 1px solid var(--separator-soft); }
.card-fields { flex: 1; min-inline-size: 0; }
.card-fields small { display: block; margin-block-start: 6px; font-size: 11px; color: var(--label-2); overflow-wrap: anywhere; }
.card-actions { display: flex; align-items: center; gap: 4px; }
@media (max-width: 1180px) { .dashboard-grid { grid-template-columns: repeat(var(--dashboard-medium-columns, 2), minmax(0, 1fr)); } }
@media (max-width: 820px) { .dashboard-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 700px) {
 .controls { grid-template-columns: 1fr 1fr; }
 .controls .name { grid-column: 1/-1; }
 .editor-cards li { align-items: start; flex-wrap: wrap; }
 .card-actions { inline-size: 100%; justify-content: end; }
 .view-actions { inline-size: 100%; }
 .add-row { flex-wrap: wrap; }
 .add-row > :first-child { flex-basis: 100%; }
 .actions { align-items: start; }
}
</style>
