<template>
  <div class="behavior-page reports-page">
    <header class="intro"><div><h2>{{ ui.t('گزارش‌ساز') }}</h2><p class="sub">{{ ui.t('نمای دلخواه از گزارش‌های موجود بسازید و ذخیره کنید.') }}</p></div><NuxtLink to="/reports/explore" class="secondary">{{ ui.t('تحلیل سفارشی') }}</NuxtLink></header>
    <section class="card" :aria-label="ui.t('تنظیم گزارش')">
      <div class="report-controls">
        <label><span>{{ ui.t('منبع گزارش') }}</span><SearchableSelect :model-value="form.dataset" :options="datasetOptions" :label="ui.t('منبع گزارش')" @update:model-value="changeDataset" /></label>
        <div><span>{{ ui.t('بازه زمانی') }}</span><AnalyticsPeriod v-model="form.days" /></div>
        <label v-if="form.dataset==='services'"><span>{{ ui.t('نوع نمایندگی') }}</span><SearchableSelect v-model="form.kind" :options="kindOptions" :label="ui.t('نوع نمایندگی')" :searchable="false" /></label>
        <label><span>{{ ui.t('مرتب‌سازی') }}</span><SearchableSelect v-model="form.sortBy" :options="sortOptions" :label="ui.t('مرتب‌سازی')" :searchable="false" /></label>
        <label><span>{{ ui.t('جهت مرتب‌سازی') }}</span><SearchableSelect :model-value="form.descending?'desc':'asc'" :options="orderOptions" :label="ui.t('جهت مرتب‌سازی')" :searchable="false" @update:model-value="value=>form.descending=value==='desc'" /></label>
        <label><span>{{ ui.t('تعداد ردیف') }}</span><SearchableSelect :model-value="String(form.limit)" :options="limitOptions" :label="ui.t('تعداد ردیف')" :searchable="false" @update:model-value="value=>form.limit=Number(value)" /></label>
      </div>
      <p class="hint">{{ ui.t(dataset.description) }}</p>
      <fieldset class="column-picker"><legend>{{ ui.t('ستون‌های جدول') }}</legend><label v-for="column in dataset.columns" :key="column.id"><input type="checkbox" :checked="form.columns.includes(column.id)" :disabled="form.columns.length===1&&form.columns[0]===column.id" @change="toggleColumn(column.id)" /><span>{{ display.fieldName(column.id,column.label) }}</span></label></fieldset>
      <div class="actions"><label class="search"><Search :size="16" aria-hidden="true" /><input v-model="form.search" type="search" maxlength="200" :placeholder="ui.t('جست‌وجو در متن ردیف‌ها…')" :aria-label="ui.t('جست‌وجو در متن ردیف‌ها…')" /></label><button class="primary" type="button" :disabled="loading" @click="run"><Play :size="15" aria-hidden="true" />{{ ui.t(loading?'در حال دریافت گزارش…':'اجرای گزارش') }}</button></div>
    </section>
    <p v-if="error" class="card error" role="alert">{{ ui.t(error) }}</p>
    <section v-if="report" class="card report-result">
      <div class="section-head"><h3><TableProperties :size="17" aria-hidden="true" />{{ ui.t('نتیجهٔ گزارش') }}</h3><button type="button" class="secondary" @click="download"><Download :size="15" aria-hidden="true" />{{ ui.t('خروجی CSV') }}</button></div>
      <p class="hint">{{ ui.t('{0} ردیف از {1} ردیفِ مطابق فیلتر',[nf.format(report.rows.length),nf.format(report.matchedRows)]) }}</p>
      <p v-if="report.sourceLimited" class="notice">{{ ui.t('این منبع فقط ردیف‌های پرتکرار گزارش پایه را دارد؛ نبود یک ردیف به معنی صفر بودن آن نیست.') }}</p>
      <p v-if="report.truncated" class="notice">{{ ui.t('تعداد ردیف نمایش محدود شده است؛ برای دیدن موارد بیشتر سقف ردیف را افزایش دهید.') }}</p>
      <p v-if="!report.rows.length" class="empty">{{ ui.t('در داده‌های این منبع ردیفی با این فیلتر پیدا نشد.') }}</p>
      <template v-else>
        <div :key="pageSize + ':' + page" class="table-wrap" tabindex="0" :aria-label="ui.t('جدول نتیجهٔ گزارش')">
          <table>
            <thead><tr><th v-for="column in report.columns" :key="column.id" scope="col" :class="{numeric:column.type==='number'}">{{ display.fieldName(column.id,column.label) }}</th></tr></thead>
            <tbody>
              <tr v-for="(row,index) in pageRows" :key="index">
                <td v-for="column in report.columns" :key="column.id" :class="{numeric:column.type==='number'}" :title="column.type==='path'?String(row[column.id]):undefined">
                  <span>{{ cell(row[column.id],column,row) }}</span>
                  <small v-if="column.type==='path' || column.type==='text' && row[column.id] && String(row[column.id])!==cell(row[column.id],column,row)" class="route-path" dir="ltr">{{ row[column.id] }}</small>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ReportPagination :total="report.rows.length" :page="page" :page-size="pageSize" :sizes="[25, 50, 100]" @update:page="setPage" @update:page-size="setPageSize" />
      </template>
    </section>
    <section class="card">
      <div class="section-head"><h3><Save :size="17" aria-hidden="true" />{{ ui.t('گزارش‌های ذخیره‌شده') }}</h3><span class="badge">{{ nf.format(saved.length) }}</span></div>
      <div class="actions"><input v-model="reportName" maxlength="60" :placeholder="ui.t('نام گزارش جدید')" :aria-label="ui.t('نام گزارش جدید')" /><button class="secondary" type="button" :disabled="saving||!reportName.trim()" @click="save"><Save :size="15" aria-hidden="true" />{{ ui.t('ذخیرهٔ تنظیمات گزارش') }}</button></div>
      <p v-if="savedError" class="error" role="alert">{{ ui.t(savedError) }}</p><p v-if="savedMessage" class="hint" role="status">{{ ui.t(savedMessage) }}</p>
      <p v-if="savedLoading" class="empty">{{ ui.t('در حال دریافت گزارش‌های ذخیره‌شده…') }}</p>
      <p v-else-if="!saved.length" class="empty">{{ ui.t('هنوز گزارشی ذخیره نشده است.') }}</p>
      <ul v-else class="saved-list"><li v-for="item in saved" :key="item.id"><div><strong>{{ item.name }}</strong><small>{{ ui.t(REPORT_DATASETS.find(source=>source.id===item.spec.dataset)?.label??'') }}</small></div><button class="secondary" type="button" @click="open(item)">{{ ui.t('باز کردن گزارش') }}</button><button class="delete" type="button" :disabled="removing===item.id" :aria-label="ui.t('حذف گزارش')" @click="remove(item)"><Trash2 :size="17" aria-hidden="true" /></button></li></ul>
    </section>
  </div>
</template>
<script setup lang="ts">
import {Download,Play,Save,Search,TableProperties,Trash2} from 'lucide-vue-next'
import {REPORT_DATASETS,SERVICE_KINDS,defaultReportSpec,parseReportSpec,reportCsv,type ReportColumn,type ReportSpec,type ReportTable} from '../../shared/reports/view'
import {KIND_LABEL,type VendorKindName} from '~/composables/useBusiness'
import {pageTitle} from '~/utils/pageTitle'
import '~/assets/css/behavior.css'
interface Saved {id:string;name:string;spec:ReportSpec;createdAt:string}
definePageMeta({title:'گزارش‌ساز'})
const ui=useLocale(),nf=ui.numberFormatter(),form=ref<ReportSpec>(defaultReportSpec())
const report=shallowRef<ReportTable|null>(null),loading=ref(false),error=ref('')
const { page, pageSize, pageRows, setPage, setPageSize } = useReportPagination(computed(() => report.value?.rows ?? []))
const saved=ref<Saved[]>([]),savedLoading=ref(false),savedError=ref(''),savedMessage=ref(''),reportName=ref(''),saving=ref(false),removing=ref('')
const dataset=computed(()=>REPORT_DATASETS.find(item=>item.id===form.value.dataset)!)
const datasetOptions=REPORT_DATASETS.map(item=>({value:item.id,label:item.label}))
const kindOptions=SERVICE_KINDS.map(value=>({value,label:KIND_LABEL[value as VendorKindName]}))
const sortOptions=computed(()=>dataset.value.columns.map(item=>({value:item.id,label:item.label})))
const orderOptions=[{value:'desc',label:'نزولی'},{value:'asc',label:'صعودی'}]
const limitOptions=computed(()=>[25,50,100,500,1000].map(value=>({value:String(value),label:nf.format(value)})))
let request=0,controller:AbortController|undefined
function invalidate(){request++;controller?.abort();report.value=null;loading.value=false;error.value=''}
watch(form,invalidate,{deep:true,flush:'sync'})
function changeDataset(value:string){const next=defaultReportSpec(value);next.days=form.value.days;form.value=next}
function toggleColumn(id:string){const columns=form.value.columns;if(columns.includes(id)){if(columns.length>1)form.value.columns=columns.filter(value=>value!==id)}else form.value.columns=[...columns,id]}
async function authError(reason:unknown){if((reason as {statusCode?:number}).statusCode===401)await navigateTo('/login')}
async function run(){
 const spec=parseReportSpec(form.value);if(!spec)return
 invalidate();const id=request;controller=new AbortController();loading.value=true
 try {const result=await $fetch<ReportTable>('/api/reports/query',{method:'POST',body:spec,signal:controller.signal});if(id===request)report.value=result}
 catch(reason){if(id!==request)return;await authError(reason);const code=(reason as {data?:{statusMessage?:string}}).data?.statusMessage;error.value=code==='analytics_eligibility_update_required'||code==='analytics_api_not_loaded'?'برای نمایش این گزارش، نسخهٔ تازهٔ API تارانتولا باید منتشر شود.':'گزارش در دسترس نیست. دوباره تلاش کنید؛ خطای اتصال یا محدودیت پردازش به معنی صفر بودن آمار نیست.'}
 finally{if(id===request)loading.value=false}
}
const { eventName } = useEventDisplay()
const display = useReportDisplay()
function cell(value:unknown,column:ReportColumn,row:Record<string,unknown>={}){
 if(column.type==='text'&&value!=null){
  if(report.value?.spec.dataset==='event_types'&&column.id==='name')return eventName(String(value))
  const nameField=({productId:'name',vendorId:'vendorName',serviceId:'serviceName'} as Record<string,string>)[column.id]
  if(nameField)return typeof row[nameField]==='string'&&String(row[nameField]).trim()?String(row[nameField]):ui.language.value==='en'?'Name unavailable':'نام در دسترس نیست'
  return display.dimensionName(column.id,String(value),column.type,row as never)
 }
 if(value===null||value===undefined)return '—'
 if(column.type==='number')return nf.format(Number(value))
 if(column.type==='date')return ui.formatDate(new Date(`${value}T12:00:00+03:30`),{year:'numeric',month:'short',day:'numeric'})
 if(column.type==='path')return ui.t(pageTitle(String(value)))
 return String(value)
}
function download(){if(!report.value)return;const url=URL.createObjectURL(new Blob([reportCsv(report.value,ui.t)],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=`tarantula-${report.value.spec.dataset}-${report.value.spec.days}d.csv`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),0)}
async function list(){savedLoading.value=true;savedError.value='';try{saved.value=await $fetch<Saved[]>('/api/reports')}catch(reason){await authError(reason);savedError.value='دریافت گزارش‌های ذخیره‌شده انجام نشد.'}finally{savedLoading.value=false}}
async function save(){
 const spec=parseReportSpec(form.value);if(!spec||saving.value||!reportName.value.trim())return
 saving.value=true;savedError.value='';savedMessage.value=''
 try{const item=await $fetch<Saved>('/api/reports',{method:'POST',body:{name:reportName.value.trim(),spec}});saved.value.push(item);reportName.value='';savedMessage.value='گزارش ذخیره شد.'}
 catch(reason){await authError(reason);savedError.value=(reason as {statusCode?:number}).statusCode===409?'نام گزارش تکراری است یا سقف گزارش‌ها پر شده است.':'ذخیرهٔ گزارش انجام نشد.'}finally{saving.value=false}
}
function open(item:Saved){form.value={...item.spec,columns:[...item.spec.columns]};void run()}
async function remove(item:Saved){
 if(!window.confirm(ui.t('گزارش «{0}» حذف شود؟',[item.name])))return
 removing.value=item.id;savedError.value='';savedMessage.value=''
 try{await $fetch(`/api/reports/${item.id}`,{method:'DELETE'});saved.value=saved.value.filter(row=>row.id!==item.id)}catch(reason){await authError(reason);savedError.value='حذف گزارش انجام نشد.'}finally{removing.value=''}
}
onMounted(list);onBeforeUnmount(invalidate)
</script>
<style scoped>
.reports-page { max-width:1280px; }.route-path{display:block;margin-block-start:4px;color:var(--label-3);font-size:11px;overflow-wrap:anywhere;}.report-controls {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;}
.report-controls label,.report-controls>div {display:grid;align-content:start;gap:8px;font-size:12px;color:var(--label-2);}
.column-picker {display:flex;flex-wrap:wrap;gap:8px 20px;margin-block:20px;padding:12px 0;border:0;border-block:1px solid var(--separator-soft);}
.column-picker legend {padding-block:8px;color:var(--label-2);font-size:12px;}.column-picker label {display:flex;align-items:center;gap:7px;min-block-size:44px;font-size:12px;cursor:pointer;}.column-picker input {accent-color:var(--tint);inline-size:16px;block-size:16px;}
.actions {display:flex;flex-wrap:wrap;gap:10px;align-items:center;}.actions>input,.actions .search {flex:1;min-inline-size:180px;}.search{display:flex;align-items:center;gap:8px;color:var(--label-3);}.search input{inline-size:100%;}
.notice{margin-block:10px;color:var(--tint-text);font-size:12px;line-height:1.8;}.saved-list{list-style:none;margin:16px 0 0;padding:0;}.saved-list li{display:flex;gap:10px;align-items:center;padding-block:12px;border-block-start:1px solid var(--separator-soft);}.saved-list li>div{flex:1;min-inline-size:0;}.saved-list strong{display:block;font-weight:500;font-size:13px;overflow-wrap:anywhere;}.saved-list small{display:block;margin-block-start:5px;color:var(--label-3);font-size:11px;}.delete{display:grid;place-items:center;inline-size:44px;block-size:44px;color:var(--label-3);}.delete:hover{color:var(--bad);}
@media(max-width:800px){.report-controls{grid-template-columns:repeat(2,minmax(0,1fr));}}@media(max-width:480px){.report-controls{grid-template-columns:1fr;}.actions .primary,.actions .secondary{flex:1;}}
</style>
