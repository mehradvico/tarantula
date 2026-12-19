<template>
  <section class="saved card" aria-labelledby="marketing-saved-title">
    <details open>
      <summary id="marketing-saved-title">ذخیره تنظیمات گزارش و ارسال دوره‌ای</summary>
      <p>تنظیمات و فیلتر ذخیره می‌شود؛ هر اجرا داده تازه می‌گیرد. گزارش‌ها فقط برای مالک پروژه در کتابخانه BI و ارسال دوره‌ای در دسترس‌اند.</p>
      <div class="fields">
        <label>گزارش ذخیره‌شده<select v-model="selected" :disabled="busy || loading"><option value="">گزارش جدید</option><option v-for="row in state?.reports ?? []" :key="row.id" :value="row.id">{{ row.name }} · نسخه {{ nf.format(row.version) }}</option></select></label>
        <label>نام گزارش<input v-model="name" maxlength="60" :disabled="busy" /></label>
        <label>بازه در اجرا<select v-model="rangeMode" :disabled="busy"><option value="fixed">همین تاریخ‌های ثابت</option><option value="rolling">روزهای منتهی به روز اجرا در تهران</option></select></label>
        <label v-if="rangeMode === 'rolling'">تعداد روز<input v-model.number="rollingDays" type="number" min="1" max="336" step="1" :disabled="busy" /></label>
      </div>
      <div class="actions"><button type="button" :disabled="busy || !selected" @click="openSelected">بازکردن تنظیمات ذخیره‌شده</button><button class="primary" type="button" :disabled="busy || !state || !name.trim()" @click="save">{{ selected ? 'ذخیره تغییر تنظیمات فعلی' : 'ذخیره تنظیمات فعلی' }}</button><button type="button" :disabled="busy || !state" @click="saveDefaults">ثبت پنج گزارش آماده با فیلتر فعلی</button><button v-if="selected" type="button" :disabled="busy" @click="removing = true">حذف گزارش ذخیره‌شده</button></div>
      <p>«ثبت پنج گزارش» فقط موارد آماده‌ای را که هنوز ذخیره نشده‌اند ایجاد می‌کند؛ گزارش‌های موجود تغییر نمی‌کنند. بازه چرخان برای ارسال دوره‌ای مناسب است.</p>
      <div class="actions"><NuxtLink to="/bi?tab=library">کتابخانه گزارش‌ها</NuxtLink><NuxtLink to="/bi?tab=subscriptions">تنظیم ارسال دوره‌ای و صندوق</NuxtLink><NuxtLink to="/growth/alerts">قوانین هشدار موجود</NuxtLink></div>
      <p>ایمیل فقط با سرویس و گیرنده مجاز تنظیم‌شده ارسال می‌شود؛ ذخیره گزارش هیچ زمان‌بندی یا هشداری را فعال نمی‌کند.</p>
      <p v-if="loading" role="status">در حال دریافت تنظیمات ذخیره‌شده…</p>
      <p v-if="message" :class="{ error: failed }" role="status">{{ message }}</p>
      <button v-if="!state && !loading" type="button" @click="load">تلاش دوباره</button>
      <div v-if="removing" class="confirmation" role="alert"><p>این گزارش حذف شود؟ زمان‌بندی وابسته پس از حذف به داده دسترسی نخواهد داشت.</p><button type="button" :disabled="busy" @click="remove">حذف گزارش</button><button type="button" @click="removing = false">انصراف</button></div>
    </details>
  </section>
</template>
<script setup lang="ts">
import type { MarketingFilters } from '~~/shared/marketing/contracts'
import { parseSavedMarketingSpec, resolveSavedMarketingFilters, savedMarketingLabels, type SavedMarketingBoard, type SavedMarketingSpec, type SavedMarketingState } from '~~/shared/marketing/saved'
const props = defineProps<{ filters: MarketingFilters; board: SavedMarketingBoard; initialId?: string }>()
const emit = defineEmits<{ open: [spec: SavedMarketingSpec]; changed: [reports: { id: string; name: string; version: number; board: SavedMarketingBoard }[]] }>()
const state = ref<SavedMarketingState | null>(null), selected = ref(''), name = ref(''), rangeMode = ref<'fixed' | 'rolling'>('rolling'), rollingDays = ref(30)
const loading = ref(false), busy = ref(false), message = ref(''), failed = ref(false), removing = ref(false)
const nf = new Intl.NumberFormat('fa-IR')
let controller: AbortController | null = null, mutation: AbortController | null = null, request = 0, disposed = false, initialOpened = false
watch(selected, value => { const saved = state.value?.reports.find(row => row.id === value); if (saved) { name.value = saved.name; rangeMode.value = saved.spec.range.mode; if (saved.spec.range.mode === 'rolling') rollingDays.value = saved.spec.range.days } else name.value = `مارکتینگ · ${savedMarketingLabels[props.board]}`; removing.value = false })
function spec() { return parseSavedMarketingSpec({ board: props.board, filters: { ...props.filters }, range: rangeMode.value === 'fixed' ? { mode: 'fixed' } : { mode: 'rolling', days: rollingDays.value } }) }
function openSelected() { const saved = state.value?.reports.find(row => row.id === selected.value); if (saved) emit('open', { ...saved.spec, filters: resolveSavedMarketingFilters(saved.spec) }) }
function status(error: unknown) { const e = error as { status?: number; statusCode?: number; response?: { status?: number } }; return e?.statusCode ?? e?.status ?? e?.response?.status }
async function load() {
  const id = ++request; controller?.abort(); controller = new AbortController(); loading.value = true
  try {
    const response = await $fetch<SavedMarketingState>('/api/marketing/saved', { signal: controller.signal })
    if (disposed || id !== request) return
    state.value = response
    emit('changed', response.reports.map(({ id, name, version, spec }) => ({ id, name, version, board: spec.board })))
    if (!initialOpened && props.initialId) { initialOpened = true; if (response.reports.some(row => row.id === props.initialId)) { selected.value = props.initialId; openSelected() } else { message.value = 'گزارش ذخیره‌شده پیدا نشد یا حذف شده است.'; failed.value = true } }
  } catch (error) { if (!disposed && id === request) { failed.value = true; message.value = status(error) === 403 ? 'گزارش‌های مارکتینگ فقط برای مالک پروژه در دسترس‌اند.' : 'دریافت تنظیمات ذخیره‌شده انجام نشد.' } }
  finally { if (!disposed && id === request) loading.value = false }
}
async function mutate(body: Record<string, unknown>) {
  if (!state.value || busy.value) return
  busy.value = true; failed.value = false; message.value = ''; mutation = new AbortController()
  try {
    const response = await $fetch<SavedMarketingState>('/api/marketing/saved', { method: 'PATCH', body: { expectedVersion: state.value.version, ...body }, signal: mutation.signal })
    if (disposed) return
    state.value = response; emit('changed', response.reports.map(({ id, name, version, spec }) => ({ id, name, version, board: spec.board }))); message.value = 'تنظیمات ذخیره شد؛ در کتابخانه و ارسال دوره‌ای قابل انتخاب است.'
    if (body.action === 'save' && !selected.value) selected.value = response.reports.find(row => row.name === name.value)?.id ?? ''
    if (body.action === 'remove') selected.value = ''
  } catch (error) {
    if (disposed) return
    if (status(error) === 409) { await load(); message.value = 'ثبت انجام نشد؛ داده هم‌زمان تغییر کرده، نام تکراری است یا سقف ۲۰ گزارش پر شده است. نسخه تازه دریافت شد؛ فرم را بررسی و دوباره ذخیره کنید.' }
    else message.value = status(error) === 403 ? 'ذخیره گزارش فقط برای مالک پروژه مجاز است.' : 'ثبت انجام نشد؛ نام، تاریخ و بُعدهای گزارش را بررسی کنید.'
    failed.value = true
  } finally { if (!disposed) busy.value = false }
}
function save() { try { const old = state.value?.reports.find(row => row.id === selected.value); if (selected.value && !old) { failed.value = true; message.value = 'این گزارش حذف شده است؛ گزارش جدید را انتخاب کنید.'; return }; void mutate({ action: 'save', name: name.value, spec: spec(), ...(old ? { id: old.id, expectedReportVersion: old.version } : {}) }) } catch { failed.value = true; message.value = 'بازه معتبر تا ۳۳۶ روز و فیلترهای معتبر لازم است.' } }
function saveDefaults() { try { void mutate({ action: 'save_defaults', spec: spec() }) } catch { failed.value = true; message.value = 'فیلتر یا تعداد روز معتبر نیست.' } }
function remove() { const old = state.value?.reports.find(row => row.id === selected.value); removing.value = false; if (old) void mutate({ action: 'remove', id: old.id, expectedReportVersion: old.version }) }
defineExpose({ saveDefaults, saving: busy, reload: load })
onMounted(() => { name.value = `مارکتینگ · ${savedMarketingLabels[props.board]}`; void load() })
watch(() => props.initialId, id => { if (id && state.value?.reports.some(row => row.id === id)) { selected.value = id; openSelected() } })
onBeforeUnmount(() => { disposed = true; request++; controller?.abort(); mutation?.abort() })
</script>
<style scoped>
.saved { padding: 18px 22px; background: var(--surface-1); border: 1px solid var(--separator-soft); border-radius: var(--r-lg); }
summary { min-block-size: 44px; align-content: center; font-weight: 700; cursor: pointer; }.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }.actions { display: flex; flex-wrap: wrap; gap: 10px; margin-block: 14px; }
label { display: grid; gap: 6px; font-size: var(--t-subhead); }p { font-size: var(--t-footnote); color: var(--label-2); line-height: 1.9; }
input, select, button { color: var(--label); background: var(--surface-2); border: 1px solid var(--separator); border-radius: var(--r-sm); font: inherit; min-block-size: 44px; padding: 10px 12px; min-inline-size: 0; }button { cursor: pointer; }.primary { background: var(--tint); color: var(--on-tint); border-color: var(--tint); }button:disabled { opacity: .45; cursor: default; }a { color: var(--tint-text); min-block-size: 44px; align-content: center; padding-inline-end: 16px; font-size: var(--t-subhead); }.error { color: var(--bad); }.confirmation { border: 1px solid var(--warn); padding: 12px; border-radius: var(--r-sm); }.confirmation button { margin-inline-end: 10px; }:focus-visible { outline: 2px solid var(--tint); outline-offset: 3px; }@media (max-width: 640px) { .fields { grid-template-columns: 1fr; }.saved { padding: 14px; } }

.saved{border-radius:16px}.saved summary{font-size:15px}.saved .fields{padding-block:14px}.saved p{max-inline-size:78ch;line-height:1.9}.saved .actions{padding-block:8px}.saved input,.saved select{inline-size:100%}
</style>
