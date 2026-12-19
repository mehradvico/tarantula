<template>
  <div class="dashboard">
    <header class="dashboard-intro">
      <div>
        <h2>نمای کلی پاستیل</h2>
        <p>رفتار کاربران، ریزش خرید و رزرو، و عملکرد فروش</p>
      </div>
      <div class="dash-actions">
        <NuxtLink to="/campaigns" class="dash-button">ساخت لینک UTM</NuxtLink>
        <NuxtLink v-if="example" to="/project-overview" class="dash-button">بازگشت به دادهٔ پروژه</NuxtLink>
        <NuxtLink v-else to="/project-overview?sample=1" class="dash-button">مشاهدهٔ نمونه</NuxtLink>
        <NuxtLink :to="example ? '/journey?example=1' : `/journey?hours=${hours}`" class="dash-button primary"><Route :size="17" /> مسیر کاربران</NuxtLink>
      </div>
    </header>

    <div v-if="example" class="dash-status sample" role="status"><FlaskConical :size="17" /> همهٔ اعداد این صفحه دادهٔ نمونه‌اند.</div>
    <div v-else class="dash-status" role="status">
      <span><i :data-state="behaviorState" />رویدادها {{ statusLabel(behaviorState) }}</span>
      <span><i :data-state="salesState" />فروش پاستیل {{ statusLabel(salesState) }}</span>
    </div>

    <section class="dash-section" aria-labelledby="product-heading">
      <header class="dash-section-head">
        <div><h2 id="product-heading">رفتار و تبدیل خرید و رزرو</h2><p>نشست‌های مشاهده‌شده در پروژه</p></div>
        <label v-if="!example">بازهٔ رفتار
          <select v-model.number="hours" class="dash-input" aria-label="بازهٔ رفتار">
            <option :value="1">۱ ساعت اخیر</option><option :value="6">۶ ساعت اخیر</option><option :value="24">۲۴ ساعت اخیر</option><option :value="168">۷ روز اخیر</option><option :value="720">۳۰ روز اخیر</option>
          </select>
        </label>
      </header>
      <ProductDashboard v-if="behavior" :data="behavior" :hours="hours" :example="example" />
      <div v-else class="dash-card unavailable">
        <p v-if="behaviorState === 'loading'" role="status">در حال دریافت رویدادها…</p>
        <template v-else>
          <div><h3>گزارش رفتار در دسترس نیست</h3><p>{{ behaviorMessage }}</p></div>
          <button type="button" class="dash-button" @click="loadBehavior">تلاش دوباره</button>
        </template>
      </div>
    </section>

    <SalesDashboard v-if="sales" :data="sales" :example="example" />
    <section v-else class="dash-section" aria-labelledby="sales-heading">
      <header class="dash-section-head"><h2 id="sales-heading">عملکرد فروش پاستیل</h2></header>
      <div class="dash-card unavailable">
        <p v-if="salesState === 'loading'" role="status">در حال دریافت دادهٔ فروش…</p>
        <template v-else>
          <div><h3>گزارش فروش در دسترس نیست</h3><p>{{ salesMessage }}</p></div>
          <button type="button" class="dash-button" @click="loadSales">تلاش دوباره</button>
        </template>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { FlaskConical, Route } from 'lucide-vue-next'
import { dashboardBehaviorSample, dashboardSalesSample } from '~/data/dashboard-sample'
import type { ProductAnalytics, SalesReport } from '~/utils/dashboard'

definePageMeta({ title: 'نمای کلی' })
type DataState = 'loading' | 'ready' | 'error'
const route = useRoute()
const example = computed(() => route.query.sample === '1')
const hours = ref(24)
const behavior = shallowRef<ProductAnalytics>()
const sales = shallowRef<SalesReport>()
const behaviorState = ref<DataState>('loading')
const salesState = ref<DataState>('loading')
const behaviorMessage = ref('')
const salesMessage = ref('')
let behaviorRequest: AbortController | undefined
let salesRequest: AbortController | undefined

const statusLabel = (state: DataState) => ({ loading: 'در حال بررسی', ready: 'متصل', error: 'در دسترس نیست' })[state]
function errorInfo(error: unknown) {
  const failure = error as { statusCode?: number; statusMessage?: string; data?: { statusMessage?: string } }
  return { code: failure.data?.statusMessage ?? failure.statusMessage, status: failure.statusCode }
}

async function loadBehavior() {
  behaviorRequest?.abort()
  if (example.value) {
    behavior.value = dashboardBehaviorSample
    behaviorState.value = 'ready'
    return
  }
  const request = new AbortController()
  behaviorRequest = request
  behavior.value = undefined
  behaviorState.value = 'loading'
  try {
    const data = await $fetch<ProductAnalytics>('/api/product-analytics', { query: { hours: hours.value }, signal: request.signal })
    if (!request.signal.aborted) {
      behavior.value = data
      behaviorState.value = 'ready'
    }
  } catch (error) {
    if (request.signal.aborted) return
    const { code, status } = errorInfo(error)
    behaviorMessage.value = code === 'journey_event_limit'
      ? 'حجم رویدادها از سقف گزارش بیشتر است. بازهٔ کوتاه‌تر را امتحان کن.'
      : status === 401 ? 'کلید خواندن پروژه پذیرفته نشد.'
        : status === 404 ? 'API متصل هنوز گزارش رفتار را ارائه نمی‌دهد.'
          : 'کنسول نتوانست از API رویدادها داده بگیرد. وضعیت API و ClickHouse را بررسی کن.'
    behaviorState.value = 'error'
  }
}

async function loadSales() {
  salesRequest?.abort()
  if (example.value) {
    sales.value = dashboardSalesSample
    salesState.value = 'ready'
    return
  }
  const request = new AbortController()
  salesRequest = request
  sales.value = undefined
  salesState.value = 'loading'
  try {
    const data = await $fetch<SalesReport>('/api/business/sales', { signal: request.signal })
    if (!request.signal.aborted) {
      sales.value = data
      salesState.value = 'ready'
    }
  } catch (error) {
    if (request.signal.aborted) return
    const { code, status } = errorInfo(error)
    salesMessage.value = code === 'business_not_connected' ? 'اتصال فقط‌خواندنی پایگاه‌دادهٔ پاستیل هنوز تنظیم نشده است.'
      : status === 401 ? 'کلید خواندن پروژه پذیرفته نشد.'
        : status === 404 ? 'API متصل هنوز گزارش فروش را ارائه نمی‌دهد.'
          : 'کنسول نتوانست دادهٔ فروش را از API پاستیل بگیرد.'
    salesState.value = 'error'
  }
}

function load() {
  void loadBehavior()
  void loadSales()
}
onMounted(load)
watch(example, load)
watch(hours, loadBehavior)
onBeforeUnmount(() => {
  behaviorRequest?.abort()
  salesRequest?.abort()
})
</script>

<style>
.dashboard { --dashboard-border: #29303c; --dashboard-surface: #151923; --dashboard-muted: #aeb8c7; --dashboard-accent: #ffad65; display: grid; gap: 20px; max-inline-size: 1450px; margin-inline: auto; min-inline-size: 0; }
.dashboard-intro, .dash-section-head, .dash-head, .dash-status, .dash-actions { display: flex; align-items: center; gap: 10px; }
.dashboard-intro, .dash-section-head { justify-content: space-between; flex-wrap: wrap; }
.dashboard-intro h2 { font-size: clamp(1.7rem, 3vw, 2.45rem); line-height: 1.15; margin-block-end: 6px; }
.dashboard-intro p, .dash-section-head p, .dash-head p, .unavailable p { font-size: .83rem; color: var(--dashboard-muted); line-height: 1.6; margin-block-start: 4px; }
.dash-actions, .dash-status { flex-wrap: wrap; }
.dash-button, .dash-input { min-block-size: var(--target); padding: 6px 11px; border: 1px solid var(--dashboard-border); border-radius: 9px; background: #1d2430; color: var(--label); font: inherit; font-size: .8rem; }
.dash-button { display: inline-flex; gap: 6px; align-items: center; font-weight: 750; }
.dash-button:hover { border-color: var(--dashboard-accent); }
.dash-button.primary { background: var(--dashboard-accent); color: #141414; }
.dash-status { padding: 9px 12px; border-block: 1px solid var(--dashboard-border); font-size: .78rem; color: var(--dashboard-muted); }
.dash-status.sample { color: #ffd1ab; background: #2a1e18; border-color: #664830; border-radius: 8px; }
.dash-status > span { display: inline-flex; align-items: center; gap: 7px; padding-inline-end: 12px; }
.dash-status i { border-radius: 50%; inline-size: 7px; block-size: 7px; background: #e2be79; }
.dash-status i[data-state='ready'] { background: #61d8b8; }
.dash-status i[data-state='error'] { background: #e48a79; }
.dash-section { display: grid; min-inline-size: 0; gap: 12px; }
.dash-section-head h2 { font-size: 1.23rem; }
.dash-section-head label { color: var(--dashboard-muted); font-size: .78rem; display: flex; align-items: center; gap: 8px; }
.dash-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 12px; }
.dash-kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.dash-card { background: var(--dashboard-surface); border: 1px solid var(--dashboard-border); border-radius: 12px; min-inline-size: 0; }
.dash-head { justify-content: space-between; flex-wrap: wrap; align-items: start; padding: 13px 15px 9px; }
.dash-head h3, .unavailable h3 { font-size: .94rem; }
.dash-head a { display: inline-flex; align-items: center; gap: 4px; color: var(--dashboard-accent); font-size: .78rem; min-block-size: 34px; }
.dash-note { padding: 7px 15px 10px; color: var(--dashboard-muted); font-size: .77rem; line-height: 1.55; }
.dash-note:empty { display: none; }
.dash-bar { block-size: 7px; overflow: hidden; border-radius: 4px; background: #273144; }
.dash-bar i { display: block; block-size: 100%; background: #eaae79; }
.dash-details summary { padding: 10px 15px; color: var(--dashboard-muted); cursor: pointer; font-size: .78rem; }
.dash-table-wrap { overflow: auto; padding: 0 12px; }
.dash-table { border-collapse: collapse; inline-size: 100%; font-size: .8rem; }
.dash-table :is(th,td) { text-align: start; padding: 9px; white-space: nowrap; border-block-end: 1px solid var(--dashboard-border); }
.dash-table thead th { background: #1f2836; color: #d3dae7; }
.unavailable { padding: 16px; display: flex; gap: 10px; align-items: center; justify-content: space-between; }
@media (max-width: 860px) { .dash-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 480px) { .dash-section-head, .unavailable { align-items: start; flex-wrap: wrap; } .dash-table-wrap { padding: 0 8px; } }
</style>
