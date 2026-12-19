<template>
 <main class="history-page" :dir="localeUi.direction.value">
  <header><h2 class="large-title">تاریخچه کسب‌وکار</h2><p class="muted">رکوردهای موجود پاستیل، با نام‌های ثبت‌شده و بدون اطلاعات تماس؛ به‌صورت پیش‌فرض تمام تاریخچه نگهداری‌شده.</p></header>
  <nav class="glass dataset-tabs" aria-label="نوع تاریخچه"><button v-for="item in datasets" :key="item.id" type="button" :aria-pressed="dataset===item.id" :class="{active:dataset===item.id}" :disabled="loading" @click="selectDataset(item.id)">{{ item.label }}</button></nav>
  <form class="card filters" @submit.prevent="apply">
   <label>از روز تهران (اختیاری)<input v-model="from" type="date" /></label><label>تا روز تهران (اختیاری)<input v-model="to" type="date" /></label>
   <label>شناسه عددی کاربر (اختیاری)<input v-model="userId" inputmode="numeric" maxlength="19" placeholder="همه کاربران" /></label>
   <div class="actions"><button class="primary" type="submit" :disabled="loading">اعمال فیلتر</button><button type="button" :disabled="loading" @click="reset">تمام تاریخچه</button></div>
   <p class="muted filter-note">تاریخ‌ها میلادی و روزهای تقویمی تهران‌اند؛ هر دو تاریخ را وارد کنید یا هر دو را خالی بگذارید. بازه بر اساس زمان ثبت رکورد است.</p>
  </form>
  <p v-if="loading" class="card state" role="status">در حال دریافت تاریخچه…</p>
  <div v-else-if="error" class="card state" role="alert"><p>{{ error }}</p><button type="button" @click="load(currentAfter)">تلاش دوباره</button></div>
  <p v-if="!report && !loading && !error" class="muted" role="status">برای دریافت تاریخچه، اعمال فیلتر را بزنید.</p>
  <template v-if="report && !loading && !error">
   <section class="card coverage" aria-label="پوشش تاریخچه">
    <h3>پوشش {{ datasetLabel }}</h3><p>{{ report.query.from ? `${report.query.from} تا ${report.query.to}` : 'تمام تاریخچه نگهداری‌شده' }} · {{ report.query.userId ? `کاربر #${report.query.userId}` : 'همه کاربران' }}</p>
    <dl><div><dt>رکورد منطبق</dt><dd>{{ number(report.total) }}</dd></div><div v-if="dataset!=='users'"><dt>با نشان پرداخت</dt><dd>{{ number(report.paidCount) }}</dd></div><div v-if="dataset!=='users'"><dt>پرداخت قطعی</dt><dd>{{ number(report.appliedCount) }}</dd></div><div v-if="dataset!=='users'"><dt>موفق قدیمی</dt><dd>{{ number(report.legacyCount) }}</dd></div><div v-if="dataset!=='users'"><dt>مبلغ نامشخص</dt><dd>{{ number(report.unknownAmountCount) }}</dd></div></dl>
    <p class="muted">اولین ثبت: {{ date(report.oldestAt) }} · آخرین ثبت: {{ date(report.newestAt) }} · دریافت: {{ date(report.generatedAt) }}</p>
    <p class="muted">شمارش‌ها مربوط به رکوردهای همین برش‌اند؛ تعداد نشست یا مشتری یکتای مشترک بین پرداخت‌ها نیستند. نبود سابقه قدیمی، کامل‌بودن منبع را ثابت نمی‌کند.</p>
   </section>
   <section class="card records" aria-labelledby="records-heading"><h3 id="records-heading">رکوردهای {{ datasetLabel }}</h3>
    <div v-if="report.rows.length" class="table-wrap" role="region" tabindex="0" aria-label="جدول تاریخچه؛ قابل پیمایش افقی"><table><caption>{{ dataset === 'users' ? 'رکوردهای کاربر؛ مبلغ و وضعیت مالی کاربرد ندارد' : 'مبلغ ثبت‌شده به تومان؛ درآمد خالص نیست' }}</caption><thead><tr><th scope="col">رکورد</th><th scope="col">کاربر</th><th scope="col">زمان ثبت تهران</th><th v-if="dataset!=='users'" scope="col">زمان پرداخت تهران</th><th scope="col">نوع</th><th scope="col">کسب‌وکار</th><th scope="col">مقصد</th><th scope="col">وضعیت</th><th v-if="dataset!=='users'" scope="col">نشان پرداخت</th><th v-if="dataset!=='users'" scope="col">مبلغ ثبت‌شده</th><th scope="col">شاهد</th></tr></thead><tbody><tr v-for="row in report.rows" :key="row.id"><td><strong>{{ recordName(row) }}</strong><small dir="ltr">{{ row.id }}</small></td><td class="identity"><span>{{ dataset === 'users' ? recordName(row) : row.userKey ? (localeUi.language.value === 'en' ? 'Linked user' : 'کاربر مرتبط') : valueName('unknown') }}</span><details v-if="row.userKey"><summary>{{ localeUi.language.value === 'en' ? 'User reference' : 'شناسه مستعار کاربر' }}</summary><code dir="ltr">{{ row.userKey }}</code></details></td><td>{{ date(row.createdAt) }}</td><td v-if="dataset!=='users'">{{ date(row.paidAt) }}</td><td>{{ valueName(row.kind) }}</td><td><span>{{ vendorName(row) }}</span><small v-if="row.vendorId" dir="ltr">{{ row.vendorId }}</small></td><td><span>{{ targetName(row) }}</span><small v-if="row.targetId" dir="ltr">{{ row.targetId }}</small></td><td>{{ valueName(row.status) }}</td><td v-if="dataset!=='users'">{{ row.isPaid === null ? 'نامشخص' : row.isPaid ? 'بله' : 'خیر' }}</td><td v-if="dataset!=='users'" class="tabular">{{ row.amount === null ? 'نامشخص' : number(row.amount) }}</td><td>{{ valueName(row.evidence) }}</td></tr></tbody></table></div>
    <p v-else class="state">رکوردی با این فیلتر یافت نشد.</p>
    <nav class="actions pagination" aria-label="صفحه‌های تاریخچه"><button type="button" :disabled="!previous.length || loading" @click="prev">صفحه قبل</button><span>صفحه {{ number(pageNumber) }} · حداکثر {{ number(report.query.take) }} رکورد</span><button type="button" :disabled="!report.nextCursor || loading" @click="next">صفحه بعد</button></nav>
    <p class="muted">پیمایش رو به جلو محدودیت صفحه ندارد؛ بازگشت تا ۱۰۰ صفحه اخیر نگهداری می‌شود.</p>
   </section>
  </template>
  <aside class="card definitions"><h3>معنای داده‌ها</h3><p>پرداخت قطعی شاهد اعمال پرداخت است. موفق قدیمی و نشان پرداختِ سفارش یا رزرو، تأیید مالی APPLIED نیستند. مبلغ رکوردها را بین این چهار بخش جمع نکنید؛ یک خرید می‌تواند در چند بخش دیده شود.</p><p>تاریخچه کسب‌وکار، نشست مرورگر، منبع جذب و UTM گذشته را بازسازی نمی‌کند. نام کاربر فقط از منبع مجاز خوانده می‌شود؛ شناسه‌های مستعار قابل تبدیل به نام نیستند. در بخش کاربران، شناسه رکورد برای فیلتر عددی قابل استفاده است. ردیف‌های دارای کسب‌وکار تابع سیاست فعال، تأییدشده و حذف‌نشده‌اند.</p></aside>
 </main>
</template>
<script setup lang="ts">
import { historyDatasets, parseHistoryQuery, parseHistoryReport, type HistoryDataset, type HistoryEvidence, type HistoryReport, type HistoryRow } from '~~/shared/business/history'
import { systemValueName } from '~~/shared/presentation/values'
import { parseBusinessNameReference, type BusinessNameReference } from '~~/shared/business/names'
const localeUi = useLocale()
const valueName = (value: string | null | undefined) => systemValueName(value ?? 'unknown', localeUi.language.value)
definePageMeta({title:'تاریخچه کسب‌وکار'})
const datasets=historyDatasets.map(id=>({id,label:({users:'کاربران',orders:'سفارش‌ها',bookings:'رزروها',payments:'تلاش‌های پرداخت'})[id]}))
const dataset=ref<HistoryDataset>('users'),from=ref(''),to=ref(''),userId=ref(''),report=shallowRef<HistoryReport|null>(null),loading=ref(false),error=ref(''),currentAfter=ref<string|null>(null),previous=ref<(string|null)[]>([]),pageNumber=ref(1)
function reference(type: BusinessNameReference['type'], id: unknown, kind?: string | null): BusinessNameReference | null {
 try { return parseBusinessNameReference({type,id:String(id),...(kind?{kind:kind.toLowerCase()}:{})}) } catch { return null }
}
function bookingReference(row: HistoryRow) {
 if (!row.kind || row.kind === 'store' || row.kind === 'other' || row.kind === 'user') return null
 const id = dataset.value === 'bookings' ? row.id : row.targetId
 if (!id) return null
 const parts=id.split(':'); if(parts.length!==2 || parts[0]!.toLowerCase()!==`${row.kind.toLowerCase()}reserve`)return null
 return reference('booking',parts[1],row.kind)
}
const requestedNames=computed(()=>(report.value?.rows??[]).flatMap(row=>[dataset.value==='users'?reference('user',row.id):null,row.vendorId?reference('vendor',row.vendorId,row.kind):null,bookingReference(row)].filter((ref):ref is BusinessNameReference=>ref!==null)))
const names=useBusinessNames(requestedNames)
function recordName(row:HistoryRow){const ref=dataset.value==='users'?reference('user',row.id):bookingReference(row);return ref?names.name(ref):localeUi.language.value==='en'?dataset.value==='orders'?'Product order':'Payment record':dataset.value==='orders'?'سفارش کالا':'رکورد پرداخت'}
function vendorName(row:HistoryRow){const ref=row.vendorId?reference('vendor',row.vendorId,row.kind):null;return ref?names.name(ref):'—'}
function targetName(row:HistoryRow){const ref=bookingReference(row);return ref?names.name(ref):row.targetId?(localeUi.language.value==='en'?'Product order':'سفارش کالا'):'—'}
const datasetLabel=computed(()=>datasets.find(item=>item.id===dataset.value)!.label)
const nf=new Intl.NumberFormat('fa-IR',{maximumFractionDigits:2}),df=new Intl.DateTimeFormat('fa-IR',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Tehran'})
const number=(value:number)=>nf.format(value),date=(value:string|null)=>value===null?'نامشخص':df.format(new Date(value))
let request=0,controller:AbortController|undefined
async function load(after:string|null=null){
 const version=++request;controller?.abort();controller=new AbortController();report.value=null;error.value=''
 let query;try{query=parseHistoryQuery({dataset:dataset.value,from:from.value,to:to.value,userId:userId.value,after,take:100})}catch{error.value='فیلتر معتبر نیست؛ دو تاریخ مرتب و شناسه مثبت User را بررسی کنید.';loading.value=false;return false}
 loading.value=true
 try{const raw=await $fetch('/api/business/history',{query:Object.fromEntries(Object.entries(query).filter(([,value])=>value!==null)),signal:controller.signal});if(version!==request)return false;report.value=parseHistoryReport(raw);currentAfter.value=after;return true}
 catch(cause){if(version!==request)return false;const status=(cause as {statusCode?:number;status?:number}).statusCode??(cause as {status?:number}).status;error.value=status===403?'مشاهده تاریخچه فقط برای مالک پروژه پاستیل مجاز است.':status===429?'درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.':'تاریخچه اکنون در دسترس نیست؛ دوباره تلاش کنید.';return false}
 finally{if(version===request)loading.value=false}
}
function apply(){pageNumber.value=1;previous.value=[];currentAfter.value=null;void load()}
function reset(){from.value='';to.value='';userId.value='';apply()}
function selectDataset(value:HistoryDataset){dataset.value=value;apply()}
async function next(){const cursor=report.value?.nextCursor,prior=currentAfter.value;if(!cursor)return;if(await load(cursor)){previous.value.push(prior);if(previous.value.length>100)previous.value.shift();pageNumber.value++}}
async function prev(){if(!previous.value.length)return;const cursor=previous.value[previous.value.length-1]!;if(await load(cursor)){previous.value.pop();pageNumber.value--}}
watch([from,to,userId],()=>{request++;controller?.abort();loading.value=false;report.value=null;error.value='';currentAfter.value=null;previous.value=[];pageNumber.value=1},{flush:'sync'})
onMounted(()=>{void load()})
onBeforeUnmount(()=>{request++;controller?.abort();report.value=null})
</script>
<style scoped>
.history-page{max-inline-size:1400px;margin-inline:auto;display:grid;gap:20px;min-inline-size:0;font-family:var(--font-ui)}
.large-title{font-size:var(--t-large-title);font-weight:600}.muted{color:var(--label-2);font-size:var(--t-footnote);line-height:1.8}header p{margin-block-start:8px}.card{padding:22px}h3{font-size:var(--t-headline);font-weight:600}.dataset-tabs,.actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.dataset-tabs{padding:6px;border-radius:var(--r-lg)}button,input{font:inherit;min-block-size:44px;border:1px solid var(--separator-soft);border-radius:10px;padding:8px 14px;color:var(--label);background:var(--surface-2)}button{cursor:pointer}button:hover:not(:disabled){background:var(--surface-1)}button:disabled{opacity:.45;cursor:default}.active,.primary{background:var(--tint);color:#000}button:focus-visible,input:focus-visible,.table-wrap:focus-visible{outline:2px solid var(--tint);outline-offset:3px}input{inline-size:100%;box-sizing:border-box;caret-color:var(--tint)}input::placeholder{color:var(--label-2)}.filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.filters label{display:grid;gap:6px;font-size:var(--t-footnote)}.filters .actions,.filter-note{grid-column:1/-1}.coverage,.records,.definitions{display:grid;gap:14px}dl{display:flex;flex-wrap:wrap;gap:20px 32px;margin:0}dt{font-size:var(--t-footnote);color:var(--label-2)}dd{margin:4px 0 0;font-size:var(--t-title-3);font-variant-numeric:tabular-nums}.state{padding:24px;line-height:1.8}.table-wrap{overflow:auto;max-inline-size:100%;scrollbar-color:var(--label-3) transparent}table{inline-size:100%;border-collapse:collapse;font-size:var(--t-footnote)}caption{text-align:start;color:var(--label-2);padding-block-end:12px}th,td{text-align:start;padding:12px;white-space:nowrap;border-block-end:1px solid var(--separator-soft)}th{color:var(--label-2);font-weight:600}.identity{max-inline-size:180px;white-space:normal;overflow-wrap:anywhere}.tabular{font-variant-numeric:tabular-nums}.pagination{justify-content:space-between}.definitions p{line-height:1.9;max-inline-size:75ch;color:var(--label-2)}::selection{background:var(--tint);color:#000}@media(max-width:767px){.filters{grid-template-columns:1fr}.card{padding:16px}.dataset-tabs button{flex:1 1 40%}.pagination span{order:3;flex-basis:100%;text-align:center}}
td>small{display:block;color:var(--label-2);font-size:11px;margin-block-start:5px}td strong{font-weight:500}td details summary{font-size:11px;cursor:pointer}td code{overflow-wrap:anywhere;font-size:11px}
</style>



