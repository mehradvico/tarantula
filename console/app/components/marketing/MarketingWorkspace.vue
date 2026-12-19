<template>
  <section class="workspace card" aria-labelledby="marketing-workspace-title">
    <header><div><h3 id="marketing-workspace-title">هزینه و بودجه</h3><p>هزینه تبلیغات، بودجه و رویدادهای کسب‌وکار را مدیریت کنید.</p></div><span>نسخه {{ nf.format(version) }}</span></header>
    <dl class="workspace-counts"><div><dt>ردیف هزینه ثبت‌شده</dt><dd>{{ nf.format(workspace.spend.length) }}</dd></div><div><dt>بودجه تعریف‌شده</dt><dd>{{ nf.format(workspace.budgets.length) }}</dd></div></dl>
    <details open>
      <summary>ورود هزینه تبلیغات <small>برای محاسبه هزینه جذب و بازده تبلیغات</small></summary>
      <p>فایل هزینه واقعی کمپین را انتخاب کنید؛ پیش از ثبت، ردیف‌ها و خطاها نمایش داده می‌شوند.</p>
      <details class="format-guide"><summary>قالب فایل و راهنمای ستون‌ها</summary>
      <p>CSV یا JSON تا ۱ مگابایت و ۵٬۰۰۰ ردیف. IRT = تومان؛ IRR = ریال (تقسیم بر ۱۰). ورود مجدد همان کلید روزانه، هزینه را جایگزین می‌کند.</p>
      <p>ستون‌های CSV باید دقیقاً این نام‌ها را داشته باشند؛ JSON آرایه‌ای از همین فیلدهاست:</p>
      <pre dir="ltr">date,platform,account,campaignId,adGroupId,adId,source,medium,campaign,impressions,clicks,cost,currency</pre>
      <p>تاریخ: YYYY-MM-DD؛ مقادیر cost، clicks و impressions عدد نامنفی. adGroupId و adId می‌توانند خالی باشند. source و campaign باید با UTM گزارش همسان باشند.</p>
      </details>
      <label class="file">فایل هزینه <input type="file" accept=".csv,.json,text/csv,application/json" :disabled="busy" @change="readFile" /></label>
      <p v-if="importError" role="alert" class="error">{{ importError }}</p>
      <template v-if="preview">
        <p role="status">{{ fileName }} · {{ nf.format(preview.rows.length) }} ردیف معتبر · {{ nf.format(preview.errors.length) }} خطا</p>
        <ul v-if="preview.errors.length" class="errors"><li v-for="(error, index) in preview.errors.slice(0, 30)" :key="index">ردیف {{ nf.format(error.row) }}: {{ importMessage(error.message) }}</li></ul>
        <MarketingTable v-if="preview.rows.length" caption="پیش‌نمایش هزینه پیش از ثبت" :rows="preview.rows.slice(0, 10)" :columns="spendColumns" />
        <p v-if="preview.rows.length > 10">فقط ۱۰ ردیف نخست در پیش‌نمایش دیده می‌شود.</p>
        <button class="primary" type="button" :disabled="busy || !!preview.errors.length || !preview.rows.length" @click="emit('mutate', { action: 'import_spend', text: importText, format: importFormat })">ثبت هزینه‌های تأییدشده</button>
      </template>
      <p>ردیف هزینه ذخیره‌شده: {{ nf.format(workspace.spend.length) }}</p>
    </details>
    <details>
      <summary>بودجه و هدف ماهانه</summary>
      <form class="form" @submit.prevent="saveBudget">
        <label>ماه میلادی<input v-model="budget.month" type="month" required /></label>
        <label>منبع<input v-model="budget.source" maxlength="160" required /></label>
        <label>کمپین (اختیاری)<input v-model="budget.campaign" maxlength="160" /></label>
        <label>بودجه (تومان)<input v-model.number="budget.budget" type="number" min="0" step="any" required /></label>
        <label>هدف تعداد فروش<input v-model.number="budget.salesTarget" type="number" min="0" step="1" required /></label>
        <label>هدف تعداد رزرو<input v-model.number="budget.bookingTarget" type="number" min="0" step="1" required /></label>
        <div class="actions"><button class="primary" :disabled="busy" type="submit">{{ budget.id ? 'ذخیره تغییر بودجه' : 'ثبت بودجه' }}</button><button v-if="budget.id" type="button" @click="resetBudget">انصراف از ویرایش</button></div>
      </form>
      <ul class="items"><li v-for="row in workspace.budgets" :key="row.id"><span>{{ row.month }} · {{ row.source }} / {{ row.campaign || 'همه کمپین‌ها' }} · {{ nf.format(row.budget) }} تومان</span><div class="actions"><button :disabled="busy" type="button" @click="Object.assign(budget, row)">ویرایش بودجه</button><button :disabled="busy" type="button" @click="askRemove('remove_budget', row.id)">حذف بودجه</button></div></li></ul>
    </details>
    <details>
      <summary>رویدادهای کسب‌وکار روی روند</summary>
      <form class="form" @submit.prevent="saveAnnotation">
        <label>تاریخ<input v-model="annotation.at" type="date" required /></label>
        <label>عنوان<input v-model="annotation.title" maxlength="240" required /></label>
        <label>نوع<select v-model="annotation.kind"><option v-for="(label, key) in annotationKinds" :key="key" :value="key">{{ label }}</option></select></label>
        <div class="actions"><button class="primary" :disabled="busy" type="submit">ثبت رویداد</button><button v-if="annotation.id" type="button" @click="resetAnnotation">انصراف از ویرایش</button></div>
      </form>
      <ul class="items"><li v-for="row in workspace.annotations" :key="row.id"><span>{{ row.at }} · {{ row.title }}</span><div class="actions"><button :disabled="busy" type="button" @click="Object.assign(annotation, row)">ویرایش رویداد</button><button :disabled="busy" type="button" @click="askRemove('remove_annotation', row.id)">حذف رویداد</button></div></li></ul>
    </details>
    <details>
      <summary>ثبت و پیگیری اختلاف داده</summary>
      <form class="form" @submit.prevent="saveIssue">
        <label>علت یا موضوع<input v-model="issue.reason" maxlength="240" required /></label>
        <label>وضعیت<select v-model="issue.status"><option value="open">باز</option><option value="investigating">در حال بررسی</option><option value="resolved">برطرف شده</option></select></label>
        <label class="wide">یادداشت بررسی<textarea v-model="issue.note" maxlength="1000" rows="3" /></label>
        <div class="actions"><button class="primary" :disabled="busy" type="submit">ذخیره وضعیت بررسی</button><button v-if="issue.id" type="button" @click="resetIssue">انصراف از ویرایش</button></div>
      </form>
      <ul class="items"><li v-for="row in workspace.issues" :key="row.id"><span>{{ row.reason }} · {{ issueStatuses[row.status] }}<small>{{ row.note }}</small></span><button :disabled="busy" type="button" @click="Object.assign(issue, row)">پیگیری اختلاف</button></li></ul>
    </details>
    <p v-if="formError" class="error" role="alert">{{ formError }}</p>
    <p v-if="message" :class="{ error: failed }" role="status">{{ message }}</p>
    <div v-if="removal" class="confirm" role="alert"><p>این ردیف حذف شود؟</p><button :disabled="busy" type="button" @click="confirmRemove">حذف ردیف</button><button type="button" @click="removal = null">انصراف</button></div>
  </section>
</template>

<script setup lang="ts">
import MarketingTable from './MarketingTable.vue'
import type { MarketingWorkspace, MarketingBudget, BusinessAnnotation, DataIssue, SpendImportResult } from '~~/shared/marketing/contracts'
import { parseSpendImport, parseBudget, parseAnnotation, parseIssue } from '~~/shared/marketing/validation'
defineProps<{ workspace: MarketingWorkspace; version: number; busy: boolean; message: string; failed: boolean }>()
const emit = defineEmits<{ mutate: [body: Record<string, unknown>] }>()
const nf = new Intl.NumberFormat('fa-IR')
const annotationKinds = { campaign_start: 'آغاز کمپین', campaign_stop: 'توقف کمپین', price: 'تغییر قیمت', release: 'انتشار نسخه', tracking: 'تغییر ردیابی', outage: 'قطعی سرویس' }
const issueStatuses = { open: 'باز', investigating: 'در حال بررسی', resolved: 'برطرف شده' }
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const budget = reactive<MarketingBudget>({ id: '', month: today().slice(0, 7), source: '', campaign: '', budget: 0, salesTarget: 0, bookingTarget: 0 })
const annotation = reactive<BusinessAnnotation>({ id: '', at: today(), title: '', kind: 'campaign_start' })
const issue = reactive<DataIssue>({ id: '', reason: '', status: 'open', note: '', updatedAt: '' })
const formError = ref('')
const preview = ref<SpendImportResult | null>(null)
const importText = ref(''), fileName = ref(''), importError = ref('')
const importFormat = ref<'csv' | 'json'>('csv')
const removal = ref<{ action: string; id: string } | null>(null)
let fileRequest = 0
const spendColumns = [{ key: 'date', label: 'تاریخ', kind: 'text' as const }, { key: 'source', label: 'منبع', kind: 'text' as const }, { key: 'campaign', label: 'کمپین', kind: 'text' as const }, { key: 'impressions', label: 'نمایش' }, { key: 'clicks', label: 'کلیک' }, { key: 'cost', label: 'هزینه', kind: 'money' as const }]
function resetBudget() { Object.assign(budget, { id: '', source: '', campaign: '', budget: 0, salesTarget: 0, bookingTarget: 0 }) }
function resetAnnotation() { Object.assign(annotation, { id: '', title: '', at: today(), kind: 'campaign_start' }) }
function resetIssue() { Object.assign(issue, { id: '', reason: '', status: 'open', note: '', updatedAt: '' }) }
function submit(action: string, parse: () => unknown) {
  formError.value = ''
  try { emit('mutate', { action, row: parse() }) }
  catch { formError.value = 'فیلدها را بررسی کنید؛ تاریخ معتبر، عدد نامنفی و متن بدون نشانی، تلفن یا ایمیل لازم است.' }
}
function saveBudget() { if (!budget.id) budget.id = crypto.randomUUID(); submit('save_budget', () => parseBudget({ ...budget })) }
function saveAnnotation() { if (!annotation.id) annotation.id = crypto.randomUUID(); submit('save_annotation', () => parseAnnotation({ ...annotation })) }
function saveIssue() { if (!issue.id) issue.id = crypto.randomUUID(); submit('save_issue', () => parseIssue({ ...issue, updatedAt: new Date().toISOString() })) }
function askRemove(action: string, id: string) { removal.value = { action, id } }
function confirmRemove() { if (removal.value) emit('mutate', { ...removal.value }); removal.value = null }
function importMessage(message: string) {
  const messages: Record<string, string> = { 'Invalid date': 'تاریخ معتبر نیست.', 'Invalid impressions/clicks': 'نمایش و کلیک باید عدد صحیح باشند؛ کلیک بیشتر از نمایش مجاز نیست.', 'Invalid nonnegative number': 'مقدار عددی باید نامنفی و محدود باشد.', 'Invalid or personal text': 'متن نامعتبر یا شامل اطلاعات شخصی است.', 'Missing spend field': 'ستون لازم وجود ندارد.', 'Unknown field': 'ستون ناشناخته وجود دارد.', 'Natural key has conflicting UTM mapping': 'نگاشت UTM برای کلید تکراری ناسازگار است.', 'CSV headers must exactly match allowed spend fields': 'نام ستون‌های CSV با قرارداد هزینه همسان نیست.', 'CSV column count mismatch': 'تعداد ستون‌های CSV همسان نیست.', 'Invalid selection': 'ارز یا مقدار انتخاب‌شده مجاز نیست.' }
  return messages[message] ?? 'ساختار فایل یا ردیف معتبر نیست؛ نام ستون‌ها و نوع مقادیر را بررسی کنید.'
}
async function readFile(event: Event) {
  const id = ++fileRequest
  preview.value = null; importText.value = ''; importError.value = ''
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (file.size > 1024 * 1024 || !/\.(csv|json)$/i.test(file.name)) { importError.value = 'فقط فایل CSV یا JSON تا ۱ مگابایت پذیرفته می‌شود.'; return }
  try {
    const text = await file.text()
    if (id !== fileRequest) return
    importFormat.value = /\.json$/i.test(file.name) ? 'json' : 'csv'
    importText.value = text; fileName.value = file.name
    preview.value = parseSpendImport(text, importFormat.value)
  } catch { if (id === fileRequest) importError.value = 'خواندن فایل ممکن نشد.' }
}
onBeforeUnmount(() => { fileRequest++ })
</script>

<style scoped>
.workspace { padding: 22px; background: var(--surface-1); border: 1px solid var(--separator-soft); border-radius: var(--r-lg); }
header, .actions { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
header { justify-content: space-between; } h3 { margin: 0; font-size: var(--t-title-3); }
p, header > span { font-size: var(--t-footnote); color: var(--label-2); line-height: 1.9; }
details { border-block-start: 1px solid var(--separator-soft); padding-block: 8px; }
summary { cursor: pointer; min-block-size: 44px; align-content: center; font-weight: 700; }
.form { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; padding-block: 12px; }
label { display: grid; gap: 6px; font-size: var(--t-subhead); }.wide, .form .actions { grid-column: 1 / -1; }
input, select, textarea, button { font: inherit; color: var(--label); background: var(--surface-2); border: 1px solid var(--separator); border-radius: var(--r-sm); min-block-size: 44px; padding: 10px 12px; min-inline-size: 0; }
button { cursor: pointer; } button:disabled { opacity: .45; cursor: default; }.primary { background: var(--tint); color: var(--on-tint); border-color: var(--tint); font-weight: 700; }
.items { list-style: none; padding: 0; }.items li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; padding-block: 12px; border-block-end: 1px solid var(--separator-soft); font-size: var(--t-subhead); }
small { display: block; color: var(--label-2); white-space: pre-wrap; }.error, .errors { color: var(--bad); }.errors { font-size: var(--t-footnote); }
pre { overflow: auto; padding: 12px; background: var(--surface-2); font-size: var(--t-footnote); white-space: pre-wrap; overflow-wrap: anywhere; }
.confirm { padding: 14px; border: 1px solid var(--warn); border-radius: var(--r-sm); }.confirm button { margin-inline-end: 8px; }
:focus-visible { outline: 2px solid var(--tint); outline-offset: 3px; }
@media (max-width: 720px) { .form { grid-template-columns: 1fr; }.workspace { padding: 16px; } }

.workspace{border-radius:16px}.workspace>header{padding-block-end:20px}.workspace>details{padding-block:18px}.workspace>details>summary{font-size:15px}.workspace>details>summary small{display:block;color:var(--label-2);font-size:12px;font-weight:400;margin-block-start:4px}.workspace-counts{display:flex;flex-wrap:wrap;gap:20px 40px;padding-block:16px 22px;margin:0}.workspace-counts div{display:flex;align-items:baseline;gap:12px}.workspace-counts dt{font-size:13px;color:var(--label-2)}.workspace-counts dd{margin:0;font-size:20px;font-variant-numeric:tabular-nums}.format-guide{border:1px solid var(--separator-soft);padding:4px 14px;border-radius:10px;margin-block:12px 20px}.format-guide summary{font-size:13px}.file{max-inline-size:520px}.file input{inline-size:100%;padding:14px}.workspace pre{max-inline-size:100%;overflow:auto;white-space:pre}
</style>
