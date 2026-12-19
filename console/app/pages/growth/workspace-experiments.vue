<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>آزمایش A/B</h2><p>نسخه‌ها را تعریف کن، سهم ترافیک را بده و تبدیل هر نسخه را از رویدادهای پاستیل ببین.</p></div>
      <span>{{ data?.active ? `نسخهٔ فعال ${numbers.format(data.active.version)}` : 'هنوز نسخه‌ای منتشر نشده' }}</span>
    </header>
    <p v-if="status === 'pending'" role="status">در حال بارگیری آزمایش‌ها…</p>
    <div v-else-if="error" class="card workspace-panel" role="alert">
      <p>خواندن آزمایش‌ها ممکن نبود.</p><button class="workspace-button" @click="refresh()">تلاش دوباره</button>
    </div>
    <template v-else>
      <section class="card workspace-panel workspace-list">
        <div class="workspace-heading">
          <div><h3>پیش‌نویس آزمایش‌ها</h3><p>برای اجرای آزمایش، صفحهٔ پاستیل باید هر نسخه را در SDK نمایش دهد و رویداد مواجهه را ثبت کند.</p></div>
          <button type="button" class="workspace-button" :disabled="draft.length >= 20 || busy" @click="addExperiment">آزمایش جدید</button>
        </div>
        <form v-if="draft.length || data?.revision" class="workspace-form" @submit.prevent="save">
          <details v-for="(item, index) in draft" :key="item.salt" class="card workspace-panel" :open="index === draft.length - 1">
            <summary>{{ item.name || 'آزمایش جدید' }} <small dir="ltr">{{ item.key }}</small></summary>
            <div class="workspace-fields">
              <label>نام نمایشی<input v-model.trim="item.name" required maxlength="80" /></label>
              <label>کلید آزمایش در SDK<input v-model.trim="item.key" required maxlength="64" dir="ltr" placeholder="checkout_button" /></label>
              <label>رویداد تبدیل<input v-model.trim="item.goal" required maxlength="64" dir="ltr" list="experiment-goals" /></label>
              <label>مهلت تبدیل پس از مشاهده (ساعت)<input v-model.number="item.windowHours" type="number" min="1" max="168" /></label>
              <label>حداقل نمونهٔ هر نسخه<input v-model.number="item.minimumSubjects" type="number" min="100" max="1000000" /></label>
              <label>آخرین زمان مواجهه (UTC، اختیاری)<input :value="item.endsAt ?? ''" dir="ltr" placeholder="2026-12-31T23:59:00Z"
                @change="item.endsAt = ($event.target as HTMLInputElement).value.trim() || undefined" /></label>
            </div>
            <label class="inline-field"><input v-model="item.enabled" type="checkbox" /> فعال در زمان انتشار</label>
            <div v-for="(variant, position) in item.variants" :key="position" class="workspace-fields">
              <label>کلید نسخه {{ numbers.format(position + 1) }}<input v-model.trim="variant.key" required maxlength="64" dir="ltr" /></label>
              <label>سهم از ترافیک (درصد)<input v-model.number="variant.weight" required type="number" min="1" max="99" /></label>
              <button v-if="item.variants.length > 2" class="workspace-button" type="button" @click="item.variants.splice(position, 1)">حذف نسخه</button>
            </div>
            <div class="workspace-actions">
              <button v-if="item.variants.length < 4" type="button" class="workspace-button" @click="item.variants.push({ key: '', weight: 10 })">افزودن نسخه</button>
              <small>جمع سهم نسخه‌ها {{ numbers.format(item.variants.reduce((total, variant) => total + Number(variant.weight), 0)) }}٪</small>
            </div>
            <details>
              <summary>شرایط مخاطب</summary>
              <div class="workspace-fields">
                <label v-for="condition in conditions" :key="condition.key">{{ condition.label }}
                  <input :value="item.conditions[condition.key].join(', ')" dir="ltr" :placeholder="condition.example"
                    @change="item.conditions[condition.key] = ($event.target as HTMLInputElement).value.split(/[,،]/).map(value => value.trim()).filter(Boolean)" />
                </label>
              </div>
            </details>
            <button type="button" class="workspace-button" @click="draft.splice(index, 1)">حذف از پیش‌نویس</button>
          </details>
          <datalist id="experiment-goals"><option value="purchase" /><option value="booking_paid" /><option value="add_to_cart" /><option value="begin_checkout" /></datalist>
          <button type="submit" class="workspace-button primary" :disabled="busy || !dirty">ذخیرهٔ پیش‌نویس</button>
        </form>
        <div class="workspace-actions">
          <button v-if="!confirm" class="workspace-button" :disabled="dirty || busy || !data?.revision" @click="confirm = true">انتشار پیش‌نویس</button>
          <template v-else>
            <p>انتشار ممکن است کاربران را دوباره بین نسخه‌ها تقسیم کند. گزارش هر انتشار جداست.</p>
            <button class="workspace-button primary" :disabled="dirty || busy" @click="publish">تأیید انتشار</button>
            <button class="workspace-button" :disabled="busy" @click="confirm = false">انصراف</button>
          </template>
          <button v-if="data?.active" class="workspace-button" @click="download">دریافت فایل نسخهٔ فعال</button>
        </div>
        <label v-if="!data?.active">انتقال نسخهٔ قبلی از فایل JSON
          <input type="file" accept=".json,application/json" :disabled="busy || dirty" @change="importVersion" />
        </label>
        <p v-if="message" role="status">{{ message }}</p>
      </section>
      <section v-if="data?.versions.length" class="card workspace-panel workspace-list">
        <h3>نتیجه بر اساس مشاهدهٔ واقعی</h3>
        <div class="workspace-fields">
          <label>انتشار
            <select v-model.number="version">
              <option v-for="entry in data.versions" :key="entry.version" :value="entry.version">{{ numbers.format(entry.version) }} · {{ date.format(new Date(entry.publishedAt)) }}</option>
            </select>
          </label>
          <label>آزمایش
            <select v-model="experiment">
              <option v-for="entry in versionExperiments" :key="entry.key" :value="entry.key">{{ entry.name }}</option>
            </select>
          </label>
        </div>
        <button class="workspace-button" :disabled="!experiment || measuring" @click="measure">دریافت نتیجه از ClickHouse</button>
        <p v-if="measuring" role="status">در حال خواندن رویدادها…</p>
        <p v-if="measurementError" role="alert">{{ measurementError }}</p>
        <template v-if="result">
          <p>رویداد هدف <code dir="ltr">{{ result.goal }}</code> · مهلت {{ numbers.format(result.windowHours) }} ساعت · حداکثر ۳۰ روز داده</p>
          <p v-if="result.conflicts">{{ numbers.format(result.conflicts) }} شناسه در چند نسخه دیده شد و از مقایسه کنار رفت.</p>
          <p v-if="result.variants.some(row => row.eligible < result!.minimumSubjects)">در دست‌کم یک نسخه، تعداد افراد دارای مهلت کامل به حداقل تعیین‌شده نرسیده است.</p>
          <AnalysisTable :rows="result.variants.map(row => ({ ...row, rate: share(row.conversions, row.eligible) }))" :fields="resultFields" />
        </template>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { numbers, share } from '~/utils/dashboard'
import { parseExperiments, type Experiment, type ExperimentResults, type ExperimentState } from '~/utils/experiments'
import type { Field } from '~/utils/analysis'

definePageMeta({ title: 'آزمایش A/B' })
const endpoint = '/api/growth/workspace-experiments'
const { data, status, error, refresh } = useFetch<ExperimentState>(endpoint)
const draft = ref<Experiment[]>([])
const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(data.value?.draft ?? []))
const busy = ref(false)
const confirm = ref(false)
const message = ref('')
const version = ref(0)
const experiment = ref('')
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' })
const versionExperiments = computed(() => data.value?.versions.find(entry => entry.version === version.value)?.experiments ?? [])
const resultFields: Field[] = [
  { key: 'key', label: 'نسخه' }, { key: 'exposed', label: 'مشاهدهٔ یکتا', numeric: true },
  { key: 'eligible', label: 'مهلت کامل', numeric: true }, { key: 'conversions', label: 'تبدیل', numeric: true }, { key: 'rate', label: 'نرخ تبدیل' },
]
const conditions = [
  { key: 'countries', label: 'کد کشورها', example: 'IR, DE' },
  { key: 'languages', label: 'زبان‌ها', example: 'fa, en' },
  { key: 'appVersions', label: 'نسخه‌های اپ', example: '1.2.0, 1.3.0' },
] as const
const result = shallowRef<ExperimentResults & { windowHours: number; minimumSubjects: number; goal: string }>()
const measuring = ref(false)
const measurementError = ref('')
let measurement: AbortController | undefined

watch(data, (state) => {
  if (!state) return
  draft.value = JSON.parse(JSON.stringify(state.draft)) as Experiment[]
  if (!version.value) version.value = state.active?.version ?? state.versions[0]?.version ?? 0
}, { immediate: true })
watch(versionExperiments, entries => {
  if (!entries.some(entry => entry.key === experiment.value)) experiment.value = entries[0]?.key ?? ''
})
watch([version, experiment], () => {
  measurement?.abort()
  measuring.value = false
  result.value = undefined
  measurementError.value = ''
})
onBeforeUnmount(() => measurement?.abort())

function addExperiment() {
  draft.value.push({
    key: '', name: '', salt: crypto.randomUUID(), enabled: false, goal: 'purchase',
    windowHours: 24, minimumSubjects: 100, conditions: { countries: [], languages: [], appVersions: [] },
    variants: [{ key: 'control', weight: 50 }, { key: 'alternative', weight: 50 }],
  })
}

async function mutate(payload: Record<string, unknown>, success: string) {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    await $fetch(endpoint, { method: 'POST', body: { ...payload, revision: data.value?.revision ?? 0 } })
    confirm.value = false
    await refresh()
    message.value = success
  } catch (failure) {
    const statusCode = (failure as { statusCode?: number }).statusCode
    message.value = statusCode === 409
      ? 'نسخهٔ ذخیره‌شده تغییر کرده یا از قبل منتشر شده است. آزمایش را دوباره باز کن.'
      : 'عملیات انجام نشد. داده‌های آزمایش و اتصال پروژه را بررسی کن.'
  } finally { busy.value = false }
}

function save() {
  const experiments = parseExperiments(draft.value)
  if (!experiments) {
    message.value = 'کلیدها، رویداد هدف و شرایط را بررسی کن. مجموع سهم نسخه‌های هر آزمایش باید ۱۰۰٪ باشد.'
    return
  }
  void mutate({ action: 'save', experiments }, 'پیش‌نویس ذخیره شد.')
}

function publish() {
  if (!dirty.value && confirm.value) void mutate({ action: 'publish', confirm: 'publish' }, 'نسخهٔ فعال به‌روز شد.')
}

function download() {
  const active = data.value?.active
  if (!active) return
  const href = URL.createObjectURL(new Blob([JSON.stringify(active, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = href
  link.download = `tarantula-experiments-${active.version}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

async function importVersion(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file || file.size > 61_000 || data.value?.active) return
  try {
    const json = JSON.parse(await file.text()) as Record<string, unknown>
    if (!parseExperiments(json.experiments)) throw new Error('Invalid experiment snapshot')
    if (window.confirm('نسخهٔ این فایل به‌عنوان نسخهٔ فعال ثبت شود؟')) {
      await mutate({ ...json, action: 'import' }, 'نسخهٔ قبلی با همان شماره ثبت شد.')
    }
  } catch { message.value = 'فایل نسخهٔ قبلی معتبر نیست.' }
}

async function measure() {
  const task = new AbortController()
  measurement = task
  measuring.value = true
  measurementError.value = ''
  result.value = undefined
  try {
    result.value = await $fetch<NonNullable<typeof result.value>>(`${endpoint}/results`, {
      signal: task.signal, query: { version: version.value, key: experiment.value },
    })
  } catch {
    if (!task.signal.aborted) measurementError.value = 'نتیجه از ClickHouse دریافت نشد. وضعیت اتصال را در مرکز تحلیل داده بررسی کن.'
  } finally {
    if (!task.signal.aborted) measuring.value = false
  }
}
</script>

<style scoped>
summary { cursor: pointer; margin-block-end: 10px; }
.workspace-panel .inline-field { display: flex; align-items: center; gap: 8px; margin-block: 10px; }
.workspace-fields + :is(.workspace-fields, details, .workspace-actions), details > .workspace-button { margin-block-start: 10px; }
</style>
