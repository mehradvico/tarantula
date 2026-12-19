<template>
 <div class="behavior-page monitoring-page">
  <header class="intro"><div><h2>{{ ui.t('پایش اپ') }}</h2><p class="sub">{{ ui.t('خطاهای وب و کارایی نسخه‌های اپ را از رویدادهای پایش ببینید.') }}</p></div><Activity :size="23" aria-hidden="true" /></header>
  <section class="card filters" :aria-label="ui.t('فیلتر گزارش پایش')">
   <label><span>{{ ui.t('نوع گزارش') }}</span><SearchableSelect v-model="form.kind" :options="kindOptions" :label="ui.t('نوع گزارش')" :searchable="false" /></label>
   <div class="period"><span>{{ ui.t('بازه زمانی') }}</span><AnalyticsPeriod v-model="form.days" /></div>
   <label class="version"><span>{{ ui.t('نسخهٔ اپ؛ اختیاری') }}</span><input v-model="form.version" dir="ltr" maxlength="64" placeholder="2.2.23" :aria-label="ui.t('فیلتر نسخهٔ اپ')" autocomplete="off" spellcheck="false" /></label>
   <button class="primary" type="button" :disabled="loading||!query" @click="run"><RefreshCw :size="15" aria-hidden="true" />{{ ui.t(loading?'در حال دریافت گزارش…':'نمایش گزارش') }}</button>
   <p v-if="!query" class="error full">{{ ui.t('نسخه باید حداکثر ۶۴ نویسه و شامل حروف لاتین، عدد، نقطه، خط تیره یا + باشد.') }}</p>
  </section>
  <p v-if="error" class="card error" role="alert">{{ ui.t(error) }}</p>
  <p v-if="loading" class="hint" role="status">{{ ui.t('در حال دریافت گزارش پایش…') }}</p>
  <template v-if="report">
   <section class="card impact" :aria-label="ui.t('خلاصهٔ پایش')"><div><component :is="report.kind==='errors'?Bug:Timer" :size="18" aria-hidden="true" /><span>{{ ui.t(report.kind==='errors'?'تعداد وقوع خطا':'نمونهٔ کارایی') }}</span><strong>{{ nf.format(report.events) }}</strong></div><div><Users :size="18" aria-hidden="true" /><span>{{ ui.t('بازدیدکنندهٔ یکتای پایش‌شده') }}</span><strong>{{ nf.format(report.users) }}</strong></div><p class="hint" aria-live="polite">{{ ui.t('آخرین محاسبه: {0}',[ui.formatDate(new Date(report.generatedAt),{hour:'2-digit',minute:'2-digit'})]) }}</p></section>
   <section class="card results">
    <div class="section-head"><h3><component :is="report.kind==='errors'?Bug:Gauge" :size="17" aria-hidden="true" />{{ ui.t(report.kind==='errors'?'گروه‌های خطا':'شاخص‌های کارایی') }}</h3><span class="hint">{{ ui.t('{0} ردیف',[nf.format(report.kind==='errors'?report.errors.length:report.metrics.length)]) }}</span></div>
    <p v-if="report.truncated" class="notice">{{ ui.t('فهرست محدود شده است؛ آمار کل از همهٔ رویدادهای معتبر این بازه محاسبه شده است.') }}</p>
    <p v-if="report.kind==='performance'" class="hint">{{ ui.t('میانه، مقدار وسط نمونه‌هاست؛ ۹۵ درصد نمونه‌ها کمتر یا برابر صدک ۹۵ هستند. این آمار نمونهٔ پایش است و شمار کل کاربران اپ نیست.') }}</p>
    <p v-if="report.events===0" class="empty">{{ ui.t('در این بازه رویداد پایشی ثبت نشده است. SDK پایش باید روی اپ فعال باشد.') }}</p>
    <div v-else class="table-wrap" tabindex="0" :aria-label="ui.t('جدول گزارش پایش')">
     <table v-if="report.kind==='errors'"><thead><tr><th scope="col">{{ ui.t('نوع خطا') }}</th><th scope="col">{{ ui.t('محل خطا') }}</th><th scope="col">{{ ui.t('نسخهٔ اپ') }}</th><th scope="col">{{ ui.t('تعداد وقوع') }}</th><th scope="col">{{ ui.t('بازدیدکننده') }}</th><th scope="col">{{ ui.t('آخرین وقوع') }}</th></tr></thead><tbody><tr v-for="(row,index) in report.errors" :key="index"><th scope="row" class="error-type" :title="row.type">{{ errorTypeName(row.type) }}</th><td class="location"><span v-if="row.script==='unknown'">{{ ui.t('محل نامشخص') }}</span><template v-else><code dir="ltr">{{ row.script }}</code><small>{{ ui.t('خط {0}، ستون {1}',[nf.format(row.line),nf.format(row.column)]) }}</small></template></td><td>{{ release(row.version) }}</td><td class="tabular">{{ nf.format(row.events) }}</td><td class="tabular">{{ nf.format(row.users) }}</td><td class="date">{{ ui.formatDate(new Date(row.lastSeen),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}) }}</td></tr></tbody></table>
     <table v-else><thead><tr><th scope="col">{{ ui.t('شاخص') }}</th><th scope="col">{{ ui.t('نسخهٔ اپ') }}</th><th scope="col">{{ ui.t('تعداد نمونه') }}</th><th scope="col">{{ ui.t('بازدیدکننده') }}</th><th scope="col">{{ ui.t('میانه') }}</th><th scope="col">{{ ui.t('صدک ۹۵') }}</th><th scope="col">{{ ui.t('کمینه') }}</th><th scope="col">{{ ui.t('بیشینه') }}</th></tr></thead><tbody><tr v-for="(row,index) in report.metrics" :key="index"><th scope="row">{{ ui.t(METRIC_LABELS[row.metric]??(ui.language.value==='en'?'Monitoring metric':'شاخص پایش')) }}<small>{{ ui.t(row.unit==='score'?'امتیاز':'میلی‌ثانیه') }}</small></th><td>{{ release(row.version) }}</td><td class="tabular">{{ nf.format(row.samples) }}</td><td class="tabular">{{ nf.format(row.users) }}</td><td class="tabular">{{ metricNumber(row.p50,row.unit) }}</td><td class="tabular">{{ metricNumber(row.p95,row.unit) }}</td><td class="tabular">{{ metricNumber(row.minimum,row.unit) }}</td><td class="tabular">{{ metricNumber(row.maximum,row.unit) }}</td></tr></tbody></table>
    </div>
   </section>
   <p class="hint privacy"><ShieldCheck :size="15" aria-hidden="true" />{{ ui.t('این بخش فقط نوع و محل عمومی خطا و اندازه‌گیری‌های عددی را دارد؛ متن خطا و اطلاعات شخصی نمایش داده نمی‌شود.') }}</p>
  </template>
 </div>
</template>
<script setup lang="ts">
import {Activity,Bug,Gauge,RefreshCw,ShieldCheck,Timer,Users} from 'lucide-vue-next'
import {METRIC_LABELS,parseDiagnosticQuery,type DiagnosticReport} from '../../shared/diagnostics/report'
import '~/assets/css/behavior.css'
definePageMeta({title:'پایش اپ'})
const ui=useLocale(),nf=ui.numberFormatter(),milliseconds=ui.numberFormatter({maximumFractionDigits:1}),score=ui.numberFormatter({maximumFractionDigits:3})
const form=ref({kind:'errors',days:7,version:''}),report=shallowRef<DiagnosticReport|null>(null),loading=ref(false),error=ref('')
const query=computed(()=>parseDiagnosticQuery({...form.value,version:form.value.version.trim()||null})),kindOptions=[{value:'errors',label:'خطاهای وب'},{value:'performance',label:'کارایی اپ'}]
const errorTypeName=(value:string)=>({Error:['خطای برنامه','Application error'],TypeError:['خطای نوع داده','Data type error'],ReferenceError:['ارجاع نامعتبر','Invalid reference'],SyntaxError:['خطای نگارش برنامه','Syntax error'],RangeError:['مقدار خارج از محدوده','Out-of-range value'],URIError:['نشانی نامعتبر','Invalid address'],EvalError:['خطای اجرای عبارت','Expression error'],AggregateError:['چند خطای هم‌زمان','Multiple errors'],UnhandledRejection:['خطای مدیریت‌نشده','Unhandled failure']} as Record<string,string[]>)[value]?.[ui.language.value==='fa'?0:1]??(ui.language.value==='en'?'Application error':'خطای برنامه')
const release=(value:string)=>value==='unknown'?ui.t('نسخهٔ نامشخص'):value
const metricNumber=(value:number,unit:string)=>(unit==='score'?score:milliseconds).format(value)
let request=0,controller:AbortController|undefined
function invalidate(){request++;controller?.abort();report.value=null;loading.value=false;error.value=''}
watch(form,invalidate,{deep:true,flush:'sync'})
async function run(){
 const spec=query.value;if(!spec)return;invalidate();const id=request;controller=new AbortController();loading.value=true
 try{const data=await $fetch<DiagnosticReport>('/api/diagnostics',{query:{kind:spec.kind,days:spec.days,...(spec.version?{version:spec.version}:{})},signal:controller.signal});if(id===request)report.value=data}
 catch(reason){if(id!==request)return;const failure=reason as {statusCode?:number;data?:{statusMessage?:string}};if(failure.statusCode===401)await navigateTo('/login');error.value=failure.data?.statusMessage==='diagnostics_api_not_loaded'?'برای نمایش پایش، API تازهٔ تارانتولا باید منتشر شود.':failure.data?.statusMessage==='bi_queries_busy'?'دو گزارش در حال پردازش است. کمی بعد دوباره اجرا کنید.':'گزارش پایش در دسترس نیست. دوباره تلاش کنید؛ خطای اتصال به معنی صفر بودن آمار نیست.'}
 finally{if(id===request)loading.value=false}
}
onMounted(run);onBeforeUnmount(invalidate)
</script>
<style scoped>
.monitoring-page{max-inline-size:1400px;}.filters{display:grid;grid-template-columns:1fr auto 1fr auto;align-items:end;gap:16px;}.filters label,.period{display:grid;align-content:start;gap:8px;color:var(--label-2);font-size:12px;}.filters input{min-block-size:44px;inline-size:100%;}.filters .primary{min-block-size:44px;}.full{grid-column:1/-1;}.impact{display:flex;flex-wrap:wrap;gap:20px 32px;align-items:center;}.impact>div{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--label-2);}.impact svg{color:var(--tint-text);}.impact strong{font-variant-numeric:tabular-nums;color:var(--label);font-size:18px;font-weight:500;}.impact>.hint{margin-inline-start:auto;}.notice{color:var(--tint-text);font-size:12px;line-height:1.9;margin-block-start:10px;}.table-wrap{max-block-size:720px;overflow:auto;scrollbar-color:var(--separator) transparent;}.table-wrap:focus-visible{outline:2px solid var(--tint);outline-offset:3px;}.table-wrap th,.table-wrap td{vertical-align:top;}.tabular{font-variant-numeric:tabular-nums;white-space:nowrap;}.error-type{font-family:inherit;}.location{max-inline-size:350px;min-inline-size:180px;overflow-wrap:anywhere;}.location code{display:block;font-family:inherit;font-size:11px;}.location small,.table-wrap th small{display:block;font-size:11px;color:var(--label-3);margin-block-start:6px;font-weight:400;}.date{white-space:nowrap;font-size:11px;}.privacy{display:flex;gap:8px;align-items:start;}.privacy svg{flex-shrink:0;margin-block-start:4px;}@media(max-width:900px){.filters{grid-template-columns:1fr 1fr;}.impact>.hint{flex-basis:100%;margin-inline-start:0;}}@media(max-width:480px){.filters{grid-template-columns:1fr;}.impact{gap:16px;}.impact>div{flex-basis:100%;justify-content:space-between;}.impact strong{margin-inline-start:auto;}.filters .primary{inline-size:100%;}}
</style>
