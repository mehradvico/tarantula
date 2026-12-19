<template>
 <div class="behavior-page explore-page">
  <header class="intro"><div><h2>{{ ui.t('تحلیل سفارشی') }}</h2><p class="sub">{{ ui.t('منبع، گروه‌ها و شاخص‌ها را انتخاب کنید؛ محاسبه روی دادهٔ اصلی انجام می‌شود.') }}</p></div><NuxtLink to="/reports" class="secondary"><TableProperties :size="16" aria-hidden="true" />{{ ui.t('گزارش‌ساز') }}</NuxtLink></header>
  <section v-if="catalogLoading||catalogError" class="card" aria-live="polite"><p :class="catalogError?'error':'hint'">{{ ui.t(catalogError||'در حال دریافت منابع گزارش…') }}</p><button v-if="catalogError" type="button" class="secondary" @click="loadCatalog">{{ ui.t('تلاش دوباره') }}</button></section>
  <section v-if="dataset" class="card builder" :aria-label="ui.t('تنظیم گزارش')">
   <div class="controls">
    <label><span>{{ ui.t('منبع گزارش') }}</span><SearchableSelect :model-value="form.dataset" :options="sourceOptions" :label="ui.t('منبع گزارش')" @update:model-value="changeSource" /></label>
    <ExplorePeriodControls v-model="form" :disabled="loading" />
   </div><p class="hint">{{ ui.t(dataset.description) }}</p>
   <fieldset class="picker"><legend>{{ ui.t('گروه‌بندی؛ حداکثر پنج مورد') }}</legend><label v-for="field in dataset.dimensions" :key="field.id"><input type="checkbox" :checked="form.dimensions.includes(field.id)" :disabled="!form.dimensions.includes(field.id)&&form.dimensions.length>=5" @change="toggleDimension(field.id)" /><span>{{ fieldName(field.id,field.label) }}</span></label><p class="hint full">{{ ui.t('بدون گروه‌بندی، مقدار کل بازه محاسبه می‌شود. شمار یکتای ردیف‌ها را با هم جمع نکنید.') }}</p></fieldset>
   <fieldset class="picker"><legend>{{ ui.t('شاخص‌های گزارش؛ حداکثر چهار مورد') }}</legend><label v-for="field in dataset.measures" :key="field.id"><input type="checkbox" :checked="form.measures.includes(field.id)" :disabled="form.measures.includes(field.id)?(form.measures.length===1||form.filters.some(filter=>filter.field===field.id)):form.measures.length>=4" @change="toggleMeasure(field.id)" /><span>{{ fieldName(field.id,field.label) }}</span></label></fieldset>
   <div class="section-head"><h3><ListFilter :size="17" aria-hidden="true" />{{ ui.t('فیلترها') }}</h3><button class="secondary" type="button" :disabled="form.filters.length>=5" @click="addFilter"><Plus :size="15" aria-hidden="true" />{{ ui.t('افزودن فیلتر') }}</button></div>
   <p class="hint">{{ ui.t('فیلترهای متنی پیش از گروه‌بندی و فیلترهای عددی پس از محاسبه اعمال می‌شوند. همهٔ شرط‌ها باید برقرار باشند.') }}</p>
   <div v-for="(filter,index) in form.filters" :key="index" class="filter-row">
    <SearchableSelect :model-value="filter.field" :options="filterOptions" :label="ui.t('فیلد فیلتر')" @update:model-value="value=>changeFilter(index,value)" />
    <SearchableSelect v-model="filter.operator" :options="operatorOptions(filter.field)" :label="ui.t('عملگر فیلتر')" :searchable="false" />
    <input v-model="filter.value" :type="field(filter.field)?.type==='date'?'date':'text'" :inputmode="isMetric(filter.field)?'decimal':undefined" maxlength="200" :placeholder="ui.t('مقدار فیلتر')" :aria-label="ui.t('مقدار فیلتر')" />
    <button class="icon-button" type="button" :aria-label="ui.t('حذف فیلتر')" @click="form.filters.splice(index,1)"><X :size="16" aria-hidden="true" /></button>
   </div>
   <div class="controls sorting">
    <label><span>{{ ui.t('مرتب‌سازی') }}</span><SearchableSelect v-model="form.sortBy" :options="sortOptions" :label="ui.t('مرتب‌سازی')" :searchable="false" /></label>
    <label><span>{{ ui.t('جهت مرتب‌سازی') }}</span><SearchableSelect :model-value="form.descending?'desc':'asc'" :options="orderOptions" :label="ui.t('جهت مرتب‌سازی')" :searchable="false" @update:model-value="value=>form.descending=value==='desc'" /></label>
    <label><span>{{ ui.t('تعداد ردیف') }}</span><SearchableSelect :model-value="String(form.limit)" :options="limitOptions" :label="ui.t('تعداد ردیف')" :searchable="false" @update:model-value="value=>form.limit=Number(value)" /></label>
   </div>
   <div class="actions run-actions"><button class="primary" type="button" :disabled="loading||!valid" @click="run"><Play :size="15" aria-hidden="true" />{{ ui.t(loading?'در حال دریافت گزارش…':'اجرای گزارش') }}</button><button v-if="loading" type="button" class="secondary" @click="invalidate">{{ ui.t('لغو درخواست') }}</button><p v-if="!valid" class="hint" role="status">{{ ui.t('بازه را با سقف روزهای همین منبع و مقدار و نوع فیلترها کامل کنید.') }}</p></div>
  </section>
  <p v-if="error" class="card error" role="alert">{{ ui.t(error) }}</p>
  <section v-if="report" class="card results report-result">
   <div class="section-head"><h3><ChartNoAxesCombined :size="17" aria-hidden="true" />{{ ui.t('نتیجهٔ گزارش') }}</h3><button type="button" class="secondary" @click="download"><Download :size="15" aria-hidden="true" />{{ ui.t('خروجی CSV') }}</button></div>
   <div class="actions"><button class="secondary" :disabled="biExport.exporting.value" @click="biExport.download('xlsx',{query:report.query})">{{ biCopy.c('exportXlsx') }}</button><button class="secondary" :disabled="biExport.exporting.value" @click="biExport.download('print',{query:report.query})">{{ biCopy.language.value==='fa'?'چاپ / PDF مرورگر':'Print / Browser PDF' }}</button><button class="secondary" :disabled="biExport.exporting.value||!biServices.pdf||biCopy.language.value==='fa'&&!biServices.pdfPersianFont" @click="biExport.download('pdf',{query:report.query})">{{ biCopy.c('serverPdf') }}</button></div><p v-if="biExport.exportError.value" class="error">{{ biExport.exportError.value }}</p>
   <p class="hint">{{ ui.t('{0} ردیف؛ محاسبه‌شده در {1}',[nf.format(report.rows.length),ui.formatDate(new Date(report.generatedAt),{hour:'2-digit',minute:'2-digit'})]) }}</p>
   <div v-if="report.rows.length" class="actions result-modes" role="group" :aria-label="ui.t('نمایش نتیجه')">
    <button type="button" class="secondary" :aria-pressed="resultMode==='table'" @click="resultMode='table'"><TableProperties :size="16" aria-hidden="true" />{{ biCopy.c('table') }}</button>
    <button type="button" class="secondary" :aria-pressed="resultMode==='chart'" :disabled="!firstChart" @click="showChart"><ChartNoAxesCombined :size="16" aria-hidden="true" />{{ ui.language.value==='fa'?'نمودار':'Chart' }}</button>
    <button type="button" class="secondary" :aria-pressed="resultMode==='pivot'" @click="resultMode='pivot'">{{ ui.t('جدول محوری (Pivot)') }}</button>
   </div>
   <p v-if="report.truncated" class="notice">{{ ui.t('نتیجه بیش از سقف ردیف است؛ نمودار و CSV فقط همین ردیف‌ها را دارند. فیلتر را محدودتر کنید یا سقف را افزایش دهید.') }}</p>
   <p v-if="!report.rows.length" class="empty">{{ ui.t('در داده‌های این منبع ردیفی با این فیلتر پیدا نشد.') }}</p>
   <template v-else-if="resultMode==='pivot'">
    <p class="hint">{{ ui.t('Pivot روی همین ردیف‌های مجاز و همین بازه محاسبه می‌شود؛ خروجی‌های بالا جدول اصلی را دریافت می‌کنند.') }}</p>
    <ExplorePivot :table="report" />
   </template>
   <template v-else-if="resultMode==='chart'">
    <div class="controls chart-controls">
     <label><span>{{ ui.t('نمایش نتیجه') }}</span><SearchableSelect :model-value="visualization.kind" :options="chartOptions" :label="ui.t('نمایش نتیجه')" :searchable="false" @update:model-value="setChartKind" /></label>
     <label><span>{{ ui.t('شاخص نمودار') }}</span><SearchableSelect v-model="visualization.measure" :options="measureOptions" :label="ui.t('شاخص نمودار')" :searchable="false" /></label>
    </div>
    <ReportChart :table="report" :visualization="visualization" />
   </template>
   <template v-else>
    <div :key="pageSize + ':' + page" class="table-wrap" tabindex="0" :aria-label="ui.t('جدول نتیجهٔ گزارش')">
     <table>
      <thead><tr><th v-for="column in report.columns" :key="column.id" scope="col" :class="{numeric:column.type==='number'}">{{ fieldName(column.id,column.label) }}</th></tr></thead>
      <tbody>
       <tr v-for="(row,index) in pageRows" :key="index">
        <td v-for="column in report.columns" :key="column.id" :class="{numeric:column.type==='number'}">
         <span>{{ cell(row[column.id],column,row) }}</span>
         <small v-if="column.type==='path'||['event','product','vendor','service','package','vendorId'].includes(column.id)" class="route-path" dir="ltr">{{ row[column.id] }}</small>
        </td>
       </tr>
      </tbody>
     </table>
    </div>
    <ReportPagination :total="report.rows.length" :page="page" :page-size="pageSize" :sizes="[25, 50, 100]" @update:page="setPage" @update:page-size="setPageSize" />
   </template>
  </section>
  <section class="card saved-section">
   <div class="section-head"><h3><Save :size="17" aria-hidden="true" />{{ ui.t('تحلیل‌های ذخیره‌شده') }}</h3><button v-if="editing" type="button" class="secondary" @click="newReport"><Plus :size="15" aria-hidden="true" />{{ ui.t('تحلیل جدید') }}</button></div>
   <p v-if="editing" class="hint">{{ ui.t('در حال ویرایش نسخهٔ {0}',[nf.format(editing.version)]) }}</p>
   <div class="actions"><input v-model="reportName" maxlength="60" :placeholder="ui.t('نام گزارش جدید')" :aria-label="ui.t('نام گزارش جدید')" /><button class="secondary" type="button" :disabled="saving||!valid||!reportName.trim()" @click="save(false)"><Save :size="15" aria-hidden="true" />{{ ui.t(editing?'ذخیرهٔ تغییرات':'ذخیرهٔ تنظیمات گزارش') }}</button><button v-if="editing" class="secondary" type="button" :disabled="saving||!valid||!reportName.trim()" @click="save(true)">{{ ui.t('ذخیره به‌عنوان گزارش جدید') }}</button></div>
   <p v-if="savedError" class="error" role="alert">{{ ui.t(savedError) }}</p><p v-if="savedMessage" class="hint" role="status">{{ ui.t(savedMessage) }}</p>
   <p v-if="savedLoading" class="empty">{{ ui.t('در حال دریافت گزارش‌های ذخیره‌شده…') }}</p><p v-else-if="!saved.length" class="empty">{{ ui.t('هنوز گزارشی ذخیره نشده است.') }}</p>
   <ul v-else class="saved-list"><li v-for="item in saved" :key="item.id"><div><strong>{{ item.name }}</strong><small>{{ ui.t(sourceLabel(item.query.dataset)) }} · {{ ui.t('نسخهٔ {0}',[nf.format(item.version)]) }}</small></div><div class="saved-actions"><button class="secondary" type="button" :disabled="saving" @click="open(item)">{{ ui.t('باز کردن گزارش') }}</button><button class="icon-button" type="button" :aria-label="ui.t('تاریخچهٔ تنظیمات {0}',[item.name])" :disabled="historyLoading||saving" @click="history(item)"><History :size="17" aria-hidden="true" /></button><button class="icon-button delete" type="button" :disabled="removing===item.id||saving" :aria-label="ui.t('حذف گزارش')" @click="remove(item)"><Trash2 :size="17" aria-hidden="true" /></button></div></li></ul>
   <div v-if="historyFor" class="revision-list"><div class="section-head"><h3><History :size="16" aria-hidden="true" />{{ ui.t('تاریخچهٔ تنظیمات {0}',[historyFor.name]) }}</h3><button class="icon-button" type="button" :aria-label="ui.t('بستن تاریخچه')" @click="historyFor=null"><X :size="16" aria-hidden="true" /></button></div><p class="hint">{{ ui.t('۲۰ نسخهٔ قبلی تنظیمات نگه داشته می‌شود؛ دادهٔ گزارش در تاریخچه ذخیره نمی‌شود.') }}</p><p v-if="!revisions.length" class="hint">{{ ui.t('این گزارش هنوز نسخهٔ قبلی ندارد.') }}</p><ul><li v-for="revision in [...revisions].reverse()" :key="revision.version"><span>{{ ui.t('نسخهٔ {0}',[nf.format(revision.version)]) }} · {{ ui.formatDate(new Date(revision.updatedAt),{year:'numeric',month:'short',day:'numeric'}) }}</span><button class="secondary" type="button" :disabled="saving" @click="restore(revision)">{{ ui.t('بارگذاری این تنظیمات') }}</button></li></ul></div>
  </section>
 </div>
</template>
<script setup lang="ts">
import {ChartNoAxesCombined,Download,History,ListFilter,Play,Plus,Save,TableProperties,Trash2,X} from 'lucide-vue-next'
import {defaultExploreQuery,parseExploreQuery,parseVisualization,type ExploreDataset,type ExploreQuery,type ExploreTable,type Visualization} from '../../shared/reports/exploration'
import {reportCsv,type ReportColumn,type ReportRow} from '../../shared/reports/view'
import {pageTitle} from '~/utils/pageTitle'
import '~/assets/css/behavior.css'
interface Revision {version:number;name:string;query:ExploreQuery;visualization:Visualization;updatedAt:string}
interface Saved extends Revision {id:string;type:'explore';createdAt:string}
definePageMeta({path:'/reports/explore',title:'تحلیل سفارشی'})
const route=useRoute(),ui=useLocale(),nf=ui.numberFormatter(),form=ref<ExploreQuery>(defaultExploreQuery()),visualization=ref<Visualization>({kind:'table',measure:'events'})
const catalog=ref<ExploreDataset[]>([]),catalogLoading=ref(true),catalogError=ref(''),report=shallowRef<ExploreTable|null>(null),resultMode=ref<'table'|'chart'|'pivot'>('table'),loading=ref(false),error=ref('')
const { page, pageSize, pageRows, setPage, setPageSize } = useReportPagination(computed(() => report.value?.rows ?? []))
const {fieldName,dimensionName}=useReportDisplay(()=>report.value)
const saved=ref<Saved[]>([]),savedLoading=ref(true),savedError=ref(''),savedMessage=ref(''),reportName=ref(''),saving=ref(false),removing=ref(''),editing=ref<Saved|null>(null)
const historyFor=ref<Saved|null>(null),revisions=ref<Revision[]>([]),historyLoading=ref(false)
const dataset=computed(()=>catalog.value.find(item=>item.id===form.value.dataset)),valid=computed(()=>!!dataset.value&&!!parseExploreQuery(form.value))
const sourceOptions=computed(()=>catalog.value.map(item=>({value:item.id,label:item.id==='events'?(ui.language.value==='fa'?'رویدادهای وب':'Web events'):fieldName(item.id,item.label),raw:true})))
const limitOptions=computed(()=>[25,50,100,500,1000].map(value=>({value:String(value),label:nf.format(value),raw:true}))),orderOptions=[{value:'desc',label:'نزولی'},{value:'asc',label:'صعودی'}]
const selectedFields=computed(()=>[...(dataset.value?.dimensions??[]).filter(item=>form.value.dimensions.includes(item.id)),...(dataset.value?.measures??[]).filter(item=>form.value.measures.includes(item.id))])
const sortOptions=computed(()=>selectedFields.value.map(item=>({value:item.id,label:fieldName(item.id,item.label),raw:true}))),measureOptions=computed(()=>(dataset.value?.measures??[]).filter(item=>form.value.measures.includes(item.id)).map(item=>({value:item.id,label:fieldName(item.id,item.label),raw:true})))
const filterOptions=computed(()=>[...(dataset.value?.dimensions??[]),...(dataset.value?.measures??[]).filter(item=>form.value.measures.includes(item.id))].map(item=>({value:item.id,label:fieldName(item.id,item.label),raw:true})))
const biCopy=useBiCopy(),biExport=useBiExport(),biServices=ref({pdf:false,pdfPersianFont:false});let biServicesController:AbortController|undefined,biServicesDisposed=false
onMounted(async()=>{biServicesController=new AbortController();try{const value=await $fetch<typeof biServices.value>('/api/bi/services',{signal:biServicesController.signal});if(!biServicesDisposed)biServices.value=value}catch{}});onBeforeUnmount(()=>{biServicesDisposed=true;biServicesController?.abort()})
const chartOptions=computed(()=>(['table','bar','line','area','pie','funnel','map','metric'] as const).filter(kind=>parseVisualization({kind,measure:form.value.measures[0]},form.value)).map(value=>({value,label:biCopy.c(value),raw:true})))
const firstChart = computed(() => chartOptions.value.find(option => option.value !== 'table')?.value)
function setChartKind(value: string) {
 const next = parseVisualization({kind:value,measure:visualization.value.measure}, form.value)
 if (!next) return
 visualization.value = next
 if (next.kind === 'table') resultMode.value = 'table'
}
function showChart() {
 if (!firstChart.value) return
 if (visualization.value.kind === 'table') setChartKind(firstChart.value)
 if (visualization.value.kind !== 'table') resultMode.value = 'chart'
}
watch(() => visualization.value.kind, kind => {
 if (kind === 'table' && resultMode.value === 'chart') resultMode.value = 'table'
})
const sourceLabel=(id:string)=>catalog.value.find(item=>item.id===id)?.label??({events:'رویدادهای وب',product_sales:'خرید قطعی کالا',service_bookings:'رزرو قطعی خدمات'} as Record<string,string>)[id]??id
const field=(id:string)=>[...(dataset.value?.dimensions??[]),...(dataset.value?.measures??[])].find(item=>item.id===id)
const isMetric=(id:string)=>field(id)?.type==='number'
function operatorOptions(id:string){return isMetric(id)?[{value:'eq',label:'برابر با'},{value:'gte',label:'بزرگ‌تر یا برابر'},{value:'lte',label:'کوچک‌تر یا برابر'}]:[{value:'eq',label:'برابر با'},{value:'neq',label:'برابر نباشد'},...(field(id)?.type!=='date'?[{value:'contains',label:'شامل متن'}]:[])]}
let request=0,controller:AbortController|undefined,saveRequest=0,historyRequest=0
function invalidate(){request++;controller?.abort();report.value=null;loading.value=false;error.value=''}
watch(form,()=>{invalidate();if(!parseVisualization(visualization.value,form.value))visualization.value={kind:'table',measure:form.value.measures[0]!}},{deep:true,flush:'sync'})
function ensureSort(){if(![...form.value.dimensions,...form.value.measures].includes(form.value.sortBy))form.value.sortBy=form.value.measures[0]!}
function toggleDimension(id:string){form.value.dimensions=form.value.dimensions.includes(id)?form.value.dimensions.filter(value=>value!==id):[...form.value.dimensions,id];ensureSort()}
function toggleMeasure(id:string){form.value.measures=form.value.measures.includes(id)?form.value.measures.filter(value=>value!==id):[...form.value.measures,id];ensureSort()}
function changeSource(id:string){const next=defaultExploreQuery(id);next.days=form.value.days;next.from=form.value.from;next.to=form.value.to;next.groupBy=form.value.groupBy;form.value=next;visualization.value={kind:'table',measure:next.measures[0]!}}
function addFilter(){const first=dataset.value?.dimensions[0];if(first&&form.value.filters.length<5)form.value.filters.push({field:first.id,operator:'eq',value:''})}
function changeFilter(index:number,id:string){form.value.filters[index]={field:id,operator:isMetric(id)?'gte':'eq',value:''}}
async function auth(reason:unknown){if((reason as {statusCode?:number}).statusCode===401)await navigateTo('/login')}
function sourceError(reason:unknown){const code=(reason as {data?:{statusMessage?:string}}).data?.statusMessage;return code==='bi_api_not_loaded'?'برای تحلیل سفارشی، API تازهٔ تارانتولا را منتشر کنید.':code==='bi_queries_busy'?'دو گزارش در حال پردازش است. کمی بعد دوباره اجرا کنید.':'گزارش در دسترس نیست. دوباره تلاش کنید؛ خطای اتصال یا محدودیت پردازش به معنی صفر بودن آمار نیست.'}
async function loadCatalog(){catalogLoading.value=true;catalogError.value='';try{catalog.value=await $fetch<ExploreDataset[]>('/api/reports/catalog')}catch(reason){await auth(reason);catalogError.value=sourceError(reason)}finally{catalogLoading.value=false}}
async function run(){
 const query=parseExploreQuery(form.value);if(!query||!valid.value)return
 invalidate();const id=request;controller=new AbortController();loading.value=true
 try{const result=await $fetch<ExploreTable>('/api/reports/explore',{method:'POST',body:query,signal:controller.signal});if(id===request)report.value=result}
 catch(reason){if(id!==request)return;await auth(reason);error.value=sourceError(reason)}finally{if(id===request)loading.value=false}
}
function cell(value:unknown,column:ReportColumn,row:ReportRow){if(value===null||value===undefined)return '—';if(column.type==='number')return nf.format(Number(value));if(column.type==='date')return ui.formatDate(new Date(value+'T12:00:00+03:30'),{year:'numeric',month:'short',day:'numeric'});if(column.type==='path')return ui.t(pageTitle(String(value)));return dimensionName(column.id,String(value),column.type,row)}
function download(){if(!report.value)return;const url=URL.createObjectURL(new Blob([reportCsv(report.value,ui.t)],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=`tarantula-${report.value.query.dataset}-${report.value.query.from?report.value.query.from+'_'+report.value.query.to:report.value.query.days+'d'}.csv`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),0)}
async function list(){savedLoading.value=true;try{saved.value=await $fetch<Saved[]>('/api/reports',{query:{type:'explore'}})}catch(reason){await auth(reason);savedError.value='دریافت گزارش‌های ذخیره‌شده انجام نشد.'}finally{savedLoading.value=false}}
function invalidateHistory(){historyRequest++;historyLoading.value=false;historyFor.value=null}
function loadConfiguration(item:Revision){form.value=parseExploreQuery(item.query)!;visualization.value={...item.visualization};resultMode.value=item.visualization.kind==='table'?'table':'chart';reportName.value=item.name}
function open(item:Saved){if(saving.value)return;invalidateHistory();editing.value=item;loadConfiguration(item);savedMessage.value='';savedError.value='';void run()}
function newReport(){if(saving.value)return;invalidateHistory();editing.value=null;reportName.value='';form.value=defaultExploreQuery();savedMessage.value='';savedError.value=''}
async function save(copy:boolean){
 const query=parseExploreQuery(form.value),chart=query&&parseVisualization(visualization.value,query);if(!query||!chart||saving.value||!reportName.value.trim())return
 const current=copy?null:editing.value,id=++saveRequest;const body={type:'explore',name:reportName.value.trim(),query,visualization:chart,...(current?{expectedVersion:current.version}:{})}
 invalidateHistory();saving.value=true;savedError.value='';savedMessage.value=''
 try{
  const item=await $fetch<Saved>(current?`/api/reports/${current.id}`:'/api/reports',{method:current?'PUT':'POST',body})
  if(id!==saveRequest)return
  saved.value=current?saved.value.map(row=>row.id===item.id?item:row):[...saved.value,item];editing.value=item;invalidateHistory();savedMessage.value='گزارش ذخیره شد.'
 }catch(reason){await auth(reason);const code=(reason as {data?:{statusMessage?:string}}).data?.statusMessage;savedError.value=code==='report_version_conflict'?'این گزارش توسط ادمین دیگری تغییر کرده است. فهرست را تازه کنید و گزارش را دوباره باز کنید.':(reason as {statusCode?:number}).statusCode===409?'نام گزارش تکراری است یا سقف گزارش‌ها پر شده است.':'ذخیرهٔ گزارش انجام نشد.';if(code==='report_version_conflict')await list()}
 finally{saving.value=false}
}
async function remove(item:Saved){if(!window.confirm(ui.t('گزارش «{0}» حذف شود؟',[item.name])))return;invalidateHistory();removing.value=item.id;savedError.value='';try{await $fetch(`/api/reports/${item.id}`,{method:'DELETE'});saved.value=saved.value.filter(row=>row.id!==item.id);if(editing.value?.id===item.id)newReport();if(historyFor.value?.id===item.id)historyFor.value=null}catch(reason){await auth(reason);savedError.value='حذف گزارش انجام نشد.'}finally{removing.value=''}}
async function history(item:Saved){const id=++historyRequest;historyLoading.value=true;savedError.value='';try{const result=await $fetch<{version:number;revisions:Revision[]}>(`/api/reports/${item.id}/history`);if(id===historyRequest){historyFor.value={...item,version:result.version};revisions.value=result.revisions}}catch(reason){await auth(reason);savedError.value='دریافت تاریخچه انجام نشد.'}finally{if(id===historyRequest)historyLoading.value=false}}
function restore(revision:Revision){if(!historyFor.value||saving.value)return;editing.value=historyFor.value;loadConfiguration(revision);savedMessage.value='تنظیمات نسخهٔ قبلی بارگذاری شد. برای ثبت، ذخیرهٔ تغییرات را بزنید.';historyFor.value=null}
onMounted(async()=>{await Promise.all([loadCatalog(),list()]);const id=route.query.report;if(typeof id==='string'){const item=saved.value.find(row=>row.id===id);if(item)open(item)}});onBeforeUnmount(()=>{invalidate();saveRequest++;historyRequest++})
</script>
<style scoped>
.explore-page{max-inline-size:1280px;}.result-modes{margin-block:16px}.result-modes [aria-pressed=true]{background:var(--surface-2);color:var(--tint-text)}.intro .secondary{font-size:12px;min-block-size:44px;}.controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;}.controls label{display:grid;align-content:start;gap:8px;color:var(--label-2);font-size:12px;}.picker{display:flex;flex-wrap:wrap;gap:6px 24px;border:0;border-block-start:1px solid var(--separator-soft);padding:8px 0 12px;margin-block:20px 12px;}.picker legend{padding-block:4px;font-size:12px;color:var(--label-2);}.picker label{display:flex;align-items:center;gap:8px;min-block-size:44px;font-size:12px;cursor:pointer;}.picker input{inline-size:16px;block-size:16px;accent-color:var(--tint);}.picker label:has(input:disabled){opacity:.6;}.full{flex-basis:100%;}.filter-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(80px,1.3fr) 44px;gap:10px;margin-block-start:12px;}.filter-row input{inline-size:100%;min-block-size:44px;}.sorting{grid-template-columns:repeat(3,minmax(0,1fr));padding-block:20px;border-block-start:1px solid var(--separator-soft);margin-block-start:20px;}.actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center;}.actions>input{flex:1;min-inline-size:160px;}.actions button,.actions input,.secondary,.primary{min-block-size:44px;}.icon-button{display:grid;place-items:center;inline-size:44px;block-size:44px;flex-shrink:0;border-radius:9px;color:var(--label-2);}.icon-button:hover{background:var(--surface-2);color:var(--tint-text);}.delete:hover{color:var(--bad);}.chart-controls{max-inline-size:620px;margin-block:16px;}.notice{font-size:12px;line-height:1.9;color:var(--tint-text);}.route-path{display:block;font-size:11px;color:var(--label-3);overflow-wrap:anywhere;margin-block-start:4px;}.tabular{font-variant-numeric:tabular-nums;}.table-wrap:focus-visible{outline:2px solid var(--tint);outline-offset:3px;}.table-wrap td{overflow-wrap:anywhere;min-inline-size:90px;}.saved-section>.actions{margin-block-start:16px;}.saved-list{list-style:none;padding:0;margin:16px 0 0;}.saved-list>li{display:flex;align-items:center;gap:16px;padding-block:14px;border-block-start:1px solid var(--separator-soft);}.saved-list>li>div:first-child{flex:1;min-inline-size:0;}.saved-list strong{font-size:13px;font-weight:500;overflow-wrap:anywhere;}.saved-list small{display:block;font-size:11px;color:var(--label-3);margin-block-start:5px;}.saved-actions{display:flex;align-items:center;gap:6px;}.revision-list{border-block-start:1px solid var(--separator-soft);padding-block-start:20px;margin-block-start:16px;}.revision-list ul{list-style:none;margin:12px 0 0;padding:0;}.revision-list li{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-block:8px;font-size:12px;color:var(--label-2);}
@media(max-width:700px){.controls,.sorting{grid-template-columns:1fr;gap:12px;}.filter-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 44px;}.filter-row>:first-child{grid-column:1/3;}.filter-row>.icon-button{grid-column:3;grid-row:1/3;}.saved-list>li{align-items:start;flex-wrap:wrap;}.saved-actions{inline-size:100%;}.actions button{flex:1;}.revision-list li{align-items:start;flex-wrap:wrap;}}
</style>





