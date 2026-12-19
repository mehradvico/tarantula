<template>
<section class="marketing-alerts" aria-labelledby="marketing-alert-title" :aria-busy="busy">
 <div class="heading"><div><h3 id="marketing-alert-title">هشدارهای مارکتینگ</h3><p>هشدار از نسخه مشخص گزارش ذخیره‌شده ساخته می‌شود؛ داده ناقص نتیجه قطعی ندارد.</p></div><div class="actions"><button type="button" :disabled="busy" @click="load">تازه‌سازی</button><button type="button" :disabled="busy || !data" @click="check">بررسی اکنون</button></div></div>
 <p v-if="message" :class="{'error':failed}" role="status" aria-live="polite">{{ message }}</p>
 <p v-if="!data && busy">در حال دریافت قوانین…</p>
 <template v-if="data">
  <div class="provider"><span>{{ data.scheduleEnabled ? 'بررسی زمان‌بندی‌شده روشن است' : 'بررسی زمان‌بندی‌شده خاموش است؛ بررسی دستی در دسترس است' }}</span><span>{{ data.provider.configured ? 'مقصد webhook تنظیم شده است' : 'مقصد webhook متصل نیست؛ اعلان‌ها در همین صفحه می‌مانند' }}</span><span>worker عمومی webhook: {{ data.provider.worker ? 'روشن' : 'خاموش' }}</span></div>
  <form @submit.prevent="save">
   <div class="grid">
    <label>قانون<select v-model="selected" :disabled="busy" @change="openRule"><option value="">قانون جدید</option><option v-for="rule in data.state.rules" :key="rule.id" :value="rule.id">{{ reportName(rule.reportId) }} · {{ labels[rule.metric] }}</option></select></label>
    <label>گزارش ذخیره‌شده<select v-model="draft.reportId" :disabled="busy" required><option value="" disabled>گزارش را انتخاب کنید</option><option v-for="report in savedReports" :key="report.id" :value="report.id">{{ report.name }} · نسخه {{ number(report.version) }}</option></select></label>
    <label>شاخص<select v-model="draft.metric" :disabled="busy"><option v-for="metric in marketingAlertMetrics" :key="metric" :value="metric">{{ labels[metric] }}</option></select></label>
    <label>جهت<select v-model="draft.operator" :disabled="busy"><option value="above">بیشتر از آستانه</option><option value="below">کمتر از آستانه</option><option value="drop_percent">درصد افت نسبت به دوره مقایسه</option></select></label>
    <label>آستانه<input v-model.number="draft.threshold" :disabled="busy" type="number" step="any" required :min="draft.operator==='drop_percent' ? 0 : undefined"></label>
    <label>فاصله بررسی (دقیقه)<input v-model.number="draft.intervalMinutes" :disabled="busy" type="number" min="15" max="1440" required></label>
    <label>فاصله اعلان تکراری (دقیقه)<input v-model.number="draft.cooldownMinutes" :disabled="busy" type="number" min="15" max="10080" required></label>
   </div>
   <div class="checks"><label><input v-model="draft.enabled" :disabled="busy" type="checkbox">قانون فعال باشد</label><label><input v-model="draft.webhook" :disabled="busy" type="checkbox">ارسال به مقصد webhook مصوب</label></div>
   <p class="muted">افت درصدی به دوره مقایسه در گزارش نیاز دارد. تاریخ ثابت همان تاریخ می‌ماند؛ گزارش شناور هنگام بررسی با روز تهران حل می‌شود. تغییر نسخه گزارش به ثبت دوباره قانون نیاز دارد.</p>
   <div class="actions"><button class="primary" :disabled="busy || !savedReports.length" type="submit">{{ selected ? 'ذخیره نسخه قانون' : 'ساخت قانون' }}</button><button v-if="selected && removeId!==selected" type="button" :disabled="busy" @click="removeId=selected">حذف قانون</button><template v-if="selected && removeId===selected"><span>قانون حذف شود؟</span><button type="button" :disabled="busy" @click="remove">تأیید حذف</button><button type="button" :disabled="busy" @click="removeId=''">انصراف</button></template></div>
  </form>
  <p v-if="!savedReports.length" class="muted">ابتدا یک گزارش مارکتینگ ذخیره کنید؛ قانون به شناسه و نسخه همان گزارش متصل می‌شود.</p>
  <div v-if="data.state.rules.length" class="table-wrap"><table><caption>آخرین مشاهده هر قانون</caption><thead><tr><th scope="col">گزارش و شاخص</th><th scope="col">قانون</th><th scope="col">آخرین بررسی</th><th scope="col">وضعیت و مقدار</th></tr></thead><tbody><tr v-for="rule in data.state.rules" :key="rule.id"><td>{{ reportName(rule.reportId) }}<small>{{ labels[rule.metric] }} · نسخه گزارش {{ number(rule.reportVersion) }}</small><small v-if="savedReports.find(r=>r.id===rule.reportId)?.version!==rule.reportVersion" class="error">گزارش تغییر کرده یا حذف شده است</small></td><td>{{ rule.enabled ? 'فعال' : 'خاموش' }} · {{ operators[rule.operator] }} {{ number(rule.threshold) }}</td><td>{{ rule.observation ? date(rule.observation.at) : 'هنوز بررسی نشده' }}</td><td>{{ rule.observation ? statuses[rule.observation.status] : 'در انتظار' }}<small v-if="rule.observation?.value!==null && rule.observation?.value!==undefined">{{ number(rule.observation.value) }}</small></td></tr></tbody></table></div>
  <p v-else class="muted">هنوز قانونی ثبت نشده است.</p>
  <details><summary>اعلان‌ها و وضعیت ارسال ({{ number(data.state.notices.length) }})</summary><p class="muted">پذیرش webhook فقط پاسخ موفق مقصد است؛ رسیدن پیام به گیرنده را ثابت نمی‌کند. نتیجه نامشخص خودکار تکرار نمی‌شود.</p><ul v-if="data.state.notices.length" class="notices"><li v-for="notice in [...data.state.notices].reverse()" :key="notice.id"><div><strong>{{ notice.reportName }}</strong> · {{ labels[notice.metric] }}<small>{{ date(notice.createdAt) }} · مقدار {{ number(notice.value) }} · آستانه {{ number(notice.threshold) }}</small></div><span>{{ deliveries[notice.delivery] }}</span></li></ul><p v-else class="muted">اعلانی وجود ندارد؛ فعال‌بودن قانون به‌تنهایی اعلان نمی‌سازد.</p></details>
 </template>
</section>
</template>
<script setup lang="ts">
import {marketingAlertMetrics,type MarketingAlertSpec,type MarketingAlertMetric,type MarketingAlertState} from '../../../shared/marketing/alerts.ts'
const props=defineProps<{savedReports:{id:string;name:string;version:number}[]}>()
interface Response{state:MarketingAlertState;provider:{configured:boolean;worker:boolean};scheduleEnabled:boolean}
const data=ref<Response|null>(null),busy=ref(false),message=ref(''),failed=ref(false),selected=ref(''),removeId=ref('')
const draft=reactive<MarketingAlertSpec>({reportId:'',reportVersion:1,metric:'purchases',operator:'below',threshold:1,intervalMinutes:60,cooldownMinutes:60,enabled:false,webhook:false})
const labels:Record<MarketingAlertMetric,string>={purchases:'خرید قطعی',bookings:'رزرو پرداخت‌شده',sessions:'نشست',spend:'هزینه تبلیغات (تومان)',netRevenue:'درآمد خالص (تومان)',roas:'ROAS',cac:'CAC (تومان)',budgetOverPace:'بودجه‌های کامل جلوتر از آهنگ',sourceUnavailable:'تعداد منابع ناموجود',spendWithoutConversion:'هزینه بدون تبدیل منتسب (تومان)'}
const operators={above:'بیشتر از',below:'کمتر از',drop_percent:'افت درصدی بیشتر از'}
const statuses={ok:'در محدوده',breach:'عبور از آستانه',unavailable:'داده کافی نیست',report_changed:'نسخه گزارش تغییر کرده',owner_unavailable:'مالک دیگر مجوز ندارد'}
const deliveries={disabled:'ارسال بیرونی خاموش/متصل نیست',queue_full:'صف ارسال پر است',pending:'در صف',sending:'در حال ارسال؛ تأیید نشده',accepted:'مقصد پذیرفت',failed:'ارسال ناموفق',unknown:'نتیجه نامشخص؛ تکرار خودکار ندارد'}
const reportName=(id:string)=>props.savedReports.find(r=>r.id===id)?.name??'گزارش حذف‌شده یا ناموجود'
const number=(n:number)=>new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}).format(n)
const date=(s:string)=>new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'short',timeStyle:'short'}).format(new Date(s))
let controller:AbortController|undefined,disposed=false,request=0
function openRule(){removeId.value='';const rule=data.value?.state.rules.find(r=>r.id===selected.value);if(rule)for(const key of ['reportId','reportVersion','metric','operator','threshold','intervalMinutes','cooldownMinutes','enabled','webhook'] as const)Object.assign(draft,{[key]:rule[key]})}
function errorCode(error:unknown){return (error as {statusCode?:number;response?:{status?:number}}).statusCode??(error as {response?:{status?:number}}).response?.status}
async function perform(action:'load'|'save'|'remove'|'check'){
 if(busy.value)return
 busy.value=true;failed.value=false;message.value='';controller?.abort();controller=new AbortController();const current=++request
 try{
  if(action==='check'){const result=await $fetch<{busy:boolean;checked:number;delivered:number;cancelled?:boolean}>('/api/marketing/alerts/check',{method:'POST',body:{},signal:controller.signal});message.value=result.busy?'بررسی دیگری در حال اجراست.':`بررسی ${number(result.checked)} قانون؛ ${number(result.delivered)} تلاش ارسال${result.cancelled?'؛ زمان بررسی پایان یافت':''}.`}
  else if(action!=='load'){
   const old=data.value?.state.rules.find(r=>r.id===selected.value);if(!data.value||selected.value&&!old)throw Error('stale')
   const report=props.savedReports.find(r=>r.id===draft.reportId);if(action==='save'&&!report)throw Error('report_missing')
   const result=await $fetch<Response>('/api/marketing/alerts',{method:'PATCH',body:{expectedVersion:data.value.state.version,action,id:old?.id??null,expectedRuleVersion:old?.version??0,...(action==='save'?{spec:{...draft,reportVersion:report!.version}}:{})},signal:controller.signal})
   if(disposed||current!==request)return
   data.value=result;message.value=action==='save'?'قانون ذخیره شد.':'قانون حذف شد.';if(action==='remove'){selected.value='';removeId.value=''};return
  }
  const result=await $fetch<Response>('/api/marketing/alerts',{signal:controller.signal});if(!disposed&&current===request)data.value=result
 }catch(error){if(disposed||current!==request)return;failed.value=true;const code=errorCode(error);if(code===403||code===401){data.value=null;message.value='دسترسی مالک پروژه لازم است؛ داده‌های قبلی پاک شد.'}else if(code===409){message.value='نسخه قانون یا گزارش تغییر کرده است؛ تازه‌سازی کنید و دوباره ذخیره کنید.'}else if(code===429)message.value='ظرفیت بررسی پر است؛ کمی بعد دوباره تلاش کنید.';else message.value='عملیات انجام نشد؛ اتصال، نسخه گزارش و مقادیر فرم را بررسی کنید.'}
 finally{if(!disposed&&current===request)busy.value=false}
}
const load=()=>perform('load'),save=()=>perform('save'),remove=()=>perform('remove'),check=()=>perform('check')
watch(()=>props.savedReports,rows=>{if(!draft.reportId&&rows[0])draft.reportId=rows[0].id},{immediate:true})
onMounted(()=>{void load()})
onBeforeUnmount(()=>{disposed=true;request++;controller?.abort()})
</script>
<style scoped>
.marketing-alerts{font-family:var(--font-ui);padding:22px;background:var(--surface-1);border:1px solid var(--separator-soft);border-radius:var(--r-lg);color:var(--label);min-inline-size:0}.heading,.actions,.provider,.checks{display:flex;align-items:center;flex-wrap:wrap;gap:12px}.heading{justify-content:space-between;align-items:flex-start}h3{margin-block:0 8px;font-size:var(--t-title-3)}p,.provider,small{font-size:var(--t-footnote);line-height:1.9;color:var(--label-2)}p{max-inline-size:75ch}.provider{margin-block:16px;padding-block:12px;border-block:1px solid var(--separator-soft)}form{padding-block:12px 20px}.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}label{display:grid;gap:7px;font-size:var(--t-subhead)}input,select,button{font:inherit;color:var(--label);background:var(--surface-2);border:1px solid var(--separator);border-radius:var(--r-sm);min-block-size:44px;padding:10px 12px;min-inline-size:0}button{cursor:pointer}button:hover:not(:disabled){border-color:var(--tint)}button:disabled{opacity:.45;cursor:default}.primary{background:var(--tint);color:var(--on-tint);border-color:var(--tint)}.checks{margin-block:14px}.checks label{display:flex;align-items:center;gap:10px;min-block-size:44px}.checks input{inline-size:20px;block-size:20px;min-block-size:20px;accent-color:var(--tint)}.error{color:var(--bad)}.table-wrap{overflow:auto;max-inline-size:100%}table{border-collapse:collapse;inline-size:100%;min-inline-size:650px;font-size:var(--t-footnote);font-variant-numeric:tabular-nums}caption{text-align:start;font-weight:700;padding-block:14px}th,td{text-align:start;padding:12px;border-block-end:1px solid var(--separator-soft);vertical-align:top}small{display:block}summary{cursor:pointer;min-block-size:44px;align-content:center;font-size:var(--t-subhead);font-weight:700;margin-block-start:16px}.notices{list-style:none;padding:0}.notices li{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-block:12px;border-block-end:1px solid var(--separator-soft);font-size:var(--t-footnote)}:focus-visible{outline:2px solid var(--tint);outline-offset:3px}@media(max-width:800px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){.marketing-alerts{padding:16px}.grid{grid-template-columns:1fr}}@media(prefers-contrast:more){.marketing-alerts{border-color:var(--label-2)}p,small,.provider{color:var(--label)}}
</style>
