<template>
  <section id="campaign-report" class="card campaign-report" aria-labelledby="campaign-results-title">
    <header>
      <div>
        <h3 id="campaign-results-title">عملکرد لینک‌های کمپین</h3>
        <p>نشست و خرید ثبت‌شده پس از اولین برچسب کمپین در همان نشست.</p>
      </div>
      <form class="controls" @submit.prevent="load">
        <select v-model.number="hours" aria-label="بازهٔ گزارش کمپین">
          <option :value="1">۱ ساعت اخیر</option><option :value="6">۶ ساعت اخیر</option>
          <option :value="24">۲۴ ساعت اخیر</option><option :value="168">۷ روز اخیر</option><option :value="720">۳۰ روز اخیر</option>
        </select>
        <button type="submit" class="button" :disabled="loading">{{ loading ? 'در حال خواندن' : 'دریافت گزارش کمپین' }}</button>
      </form>
    </header>
    <p v-if="message" role="status">{{ message }}</p>
    <template v-if="data?.campaigns?.length">
      <p>{{ numbers.format(data.taggedSessions ?? 0) }} نشست برچسب‌دار از {{ numbers.format(data.sessions) }} نشست در بازهٔ انتخاب‌شده</p>
      <div class="controls">
        <label>جست‌وجوی کمپین <input v-model.trim="search" placeholder="نام کمپین، منبع یا کانال" /></label>
        <button type="button" class="button" :disabled="!rows.length" @click="download">دریافت CSV</button>
      </div>
      <AnalysisTable :rows="rows" :fields="fields" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { numbers, share, type ProductAnalytics } from '~/utils/dashboard'
import { toCsv, type AnalysisRow, type Field } from '~/utils/analysis'

const props = defineProps<{ auto?: boolean }>()
const hours = ref(24)
const search = ref('')
const message = ref('')
const loading = ref(false)
const data = shallowRef<ProductAnalytics>()
const fields: Field[] = [
  { key: 'campaign', label: 'کمپین' }, { key: 'source', label: 'منبع' }, { key: 'medium', label: 'کانال' },
  { key: 'sessions', label: 'نشست', numeric: true }, { key: 'purchases', label: 'نشست دارای خرید', numeric: true },
  { key: 'rate', label: 'نرخ تبدیل' },
]
const rows = computed<AnalysisRow[]>(() => (data.value?.campaigns ?? []).filter(row =>
  [row.campaign, row.source, row.medium].some(value => value.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))
).map(row => ({
  ...row, campaign: row.campaign || 'نامشخص', medium: row.medium || 'نامشخص', rate: share(row.purchases, row.sessions),
})))
let pending: AbortController | undefined
watch(hours, () => {
  pending?.abort()
  data.value = undefined
  message.value = ''
  loading.value = false
})
onBeforeUnmount(() => pending?.abort())
onMounted(() => { if (props.auto) void load() })

function download() {
  const href = URL.createObjectURL(new Blob([toCsv(fields, rows.value)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = href
  link.download = 'tarantula-campaigns.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

async function load() {
  pending?.abort()
  const request = new AbortController()
  pending = request
  data.value = undefined
  message.value = ''
  loading.value = true
  try {
    const response = await $fetch<ProductAnalytics>('/api/marketing/report', { query: { hours: hours.value }, signal: request.signal })
    if (request.signal.aborted) return
    data.value = response
    if (!response.campaigns) message.value = 'نسخهٔ API متصل گزارش کمپین را ارائه نمی‌دهد.'
    else if (!response.campaigns.length) message.value = 'نشست برچسب‌داری در این بازه ثبت نشده است.'
    else if ((response.taggedSessions ?? 0) > response.campaigns.reduce((sum, row) => sum + row.sessions, 0)) {
      message.value = 'جدول ۱۰۰ ترکیب پرتکرار کمپین، منبع و کانال را نشان می‌دهد.'
    }
  } catch (failure) {
    if (request.signal.aborted) return
    const error = failure as { statusCode?: number; data?: { statusMessage?: string } }
    message.value = error.data?.statusMessage === 'journey_event_limit' ? 'حجم رویدادها زیاد است. یک بازهٔ کوتاه‌تر را انتخاب کن.'
      : error.statusCode === 404 ? 'نسخهٔ API متصل گزارش کمپین را ارائه نمی‌دهد.'
        : 'گزارش کمپین در دسترس نیست. اتصال رویدادها را در مرکز تحلیل داده بررسی کن.'
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}
</script>

<style scoped>
.campaign-report { display: grid; gap: 12px; min-inline-size: 0; padding: 16px; }
header, .controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
header { justify-content: space-between; }
h3 { font-size: 1.03rem; }
p { color: var(--label-2); font-size: .83rem; line-height: 1.65; }
.button, select, input { min-height: 44px; padding: 6px 10px; border: 1px solid var(--separator); border-radius: 8px; color: var(--label); background: var(--surface-2); font: inherit; font-size: .82rem; }
.button:hover { border-color: var(--tint-text); }
.button:disabled { opacity: .6; }
</style>
