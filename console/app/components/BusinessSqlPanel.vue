<template>
  <section class="card studio-card" aria-labelledby="sql-heading">
    <h3 id="sql-heading">گزارش آماده با SQL</h3>
    <p>گزارش را انتخاب و اجرا کن. متن SQL بعد از اجرا برای بررسی یا استفاده در متابیس در دسترس است.</p>
    <form class="studio-actions" @submit.prevent="run">
      <label>نوع گزارش
        <select v-model="report" class="studio-input">
          <option value="vendors-by-city">تعداد Vendor به تفکیک شهر</option>
          <option value="paid-orders-by-day">سفارش‌های پرداخت‌شده به تفکیک روز</option>
        </select>
      </label>
      <label v-if="report === 'paid-orders-by-day'">بازهٔ گزارش
        <select v-model.number="days" class="studio-input">
          <option :value="7">۷ روز کامل</option><option :value="30">۳۰ روز کامل</option><option :value="90">۹۰ روز کامل</option>
        </select>
      </label>
      <button type="submit" class="studio-button primary" :disabled="state === 'loading'"><Play :size="16" /> اجرای گزارش</button>
    </form>

    <BusinessState v-if="state !== 'ready'" :state="state" @retry="run" />
    <template v-if="result">
      <AnalysisTable :rows="rows" :fields="fields" />
      <details>
        <summary>متن SQL و پارامتر</summary>
        <p v-if="report === 'paid-orders-by-day'">مقدار <code dir="ltr">@days</code> در این اجرا {{ numbers.format(days) }} است. روزها بر اساس UTC هستند.</p>
        <pre dir="ltr"><code>{{ result.sql }}</code></pre>
      </details>
    </template>
  </section>
</template>

<script setup lang="ts">
import { Play } from 'lucide-vue-next'
import { businessFailure, type BusinessState } from '~/composables/useBusiness'
import type { AnalysisRow, Field } from '~/utils/analysis'
import { numbers } from '~/utils/dashboard'

interface SqlResult { sql: string; columns: string[]; rows: (string | number | null)[][] }
const route = useRoute()
const initialReport = () => route.query.report === 'paid-orders-by-day' ? 'paid-orders-by-day' : 'vendors-by-city'
const report = ref(initialReport())
const days = ref(30)
const result = shallowRef<SqlResult>()
const state = ref<BusinessState>('ready')
const labels: Record<string, string> = { city: 'شهر', vendors: 'Vendorها', visible: 'فعال و نمایان', day: 'روز', orders: 'سفارش', gross: 'مبلغ ناخالص' }
const fields = computed<Field[]>(() => (result.value?.columns ?? []).map(key => ({
  key, label: labels[key] ?? key, numeric: key !== 'day' && key !== 'city', suffix: key === 'gross' ? 'تومان' : undefined,
})))
const rows = computed<AnalysisRow[]>(() => (result.value?.rows ?? []).map(row =>
  Object.fromEntries((result.value?.columns ?? []).map((key, index) => [key, row[index] ?? null])),
))
let pending: AbortController | undefined
watch(() => route.query.report, () => { report.value = initialReport() })
watch([report, days], () => {
  pending?.abort()
  result.value = undefined
  state.value = 'ready'
})
onBeforeUnmount(() => pending?.abort())

async function run() {
  pending?.abort()
  const task = new AbortController()
  pending = task
  result.value = undefined
  state.value = 'loading'
  try {
    const data = await $fetch<SqlResult>('/api/business/sql', { query: { report: report.value, days: days.value }, signal: task.signal })
    if (!task.signal.aborted) {
      result.value = data
      state.value = 'ready'
    }
  } catch (failure) {
    if (!task.signal.aborted) state.value = businessFailure(failure)
  }
}
</script>

<style scoped>
label { display: grid; gap: 5px; font-size: .85rem; }
form { align-items: end; }
pre { overflow: auto; margin-block-end: 0; padding: 12px; background: var(--bg); border: 1px solid var(--separator); border-radius: 9px; font-size: .76rem; }
summary { cursor: pointer; min-height: 44px; padding-block-start: 10px; }
</style>
