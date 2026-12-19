<template>
  <section class="commerce" aria-labelledby="commerce-title" :aria-busy="loading">
    <header class="commerce-header">
      <div>
        <h3 id="commerce-title">{{ copy('عملکرد فروش و رزرو', 'Sales and booking performance') }}</h3>
        <p v-if="report"><bdi>{{ formatDay(report.from) }}</bdi> {{ copy('تا', 'to') }} <bdi>{{ formatDay(report.to) }}</bdi></p>
      </div>
      <div class="commerce-filters">
        <label>{{ copy('بازهٔ زمانی', 'Date range') }}
          <SearchableSelect v-model="days" :options="rangeOptions" :label="copy('بازهٔ زمانی', 'Date range')" :searchable="false" />
        </label>
        <label>{{ copy('گروه‌بندی زمانی', 'Date grouping') }}
          <SearchableSelect v-model="groupBy" :options="groupOptions" :label="copy('گروه‌بندی زمانی', 'Date grouping')" :searchable="false" />
        </label>
      </div>
    </header>

    <div v-if="error" class="card commerce-message" role="alert">
      <p>{{ error }}</p>
      <button type="button" class="commerce-button" @click="load">{{ copy('تلاش دوباره', 'Retry') }}</button>
    </div>
    <p v-else-if="loading" class="card commerce-message" role="status">{{ copy('در حال دریافت دادهٔ نمودارها…', 'Loading chart data…') }}</p>
    <template v-else-if="report">
      <p v-if="!report.complete" class="commerce-notice" role="status">{{ copy('پوشش دادهٔ خرید یا رزرو کامل نیست. نمودارها فقط داده‌های در دسترس را نشان می‌دهند.', 'Purchase or booking coverage is incomplete. Charts show the available data.') }}</p>
      <p v-else-if="report.missingRevenue" class="commerce-notice" role="status">
        {{ nf.format(report.missingRevenue) }} {{ copy('پرداخت مبلغ خالص ثبت‌شده ندارد. جمع و نمودار درآمد بر اساس مبلغ‌های ثبت‌شده‌اند.', 'payments have no net amount. Revenue totals and charts use recorded amounts.') }}
      </p>
      <div class="commerce-primary">
        <article class="card commerce-widget">
          <h4>{{ trendName }}</h4>
          <OverviewCommerceTrend :periods="report.periods" :label="trendName" :period-label="periodLabel" />
        </article>
        <div class="commerce-side">
          <article class="card commerce-widget revenue-summary">
            <h4>{{ report.missingRevenue ? copy('درآمد خالص ثبت‌شده', 'Recorded net revenue') : copy('درآمد خالص بازه', 'Period net revenue') }}</h4>
            <div class="revenue-value">
              <strong class="tabular">{{ money(report.revenue) }}</strong>
              <span v-if="report.revenue !== null">{{ copy('تومان', 'toman') }}</span>
            </div>
            <p v-if="report.previousRevenue !== null" class="commerce-caption">
              {{ copy('درآمد دورهٔ قبلی', 'Previous period revenue') }} · {{ money(report.previousRevenue) }}
            </p>
            <p v-if="report.revenueChange !== null" class="comparison" :class="{ positive: report.revenueChange > 0, negative: report.revenueChange < 0 }">
              {{ percent.format(report.revenueChange) }} {{ copy('نسبت به دورهٔ قبلی', 'vs. previous period') }}
            </p>
          </article>
          <article class="card commerce-widget">
            <h4>{{ copy('پیشرفت هدف فروش ماهانه', 'Monthly sales goal progress') }}</h4>
            <template v-if="activeGoal">
              <SearchableSelect v-if="goalOptions.length > 1" v-model="goalId" :options="goalOptions" :label="copy('انتخاب هدف فروش', 'Choose a sales goal')" />
              <p v-else class="commerce-caption">{{ goalLabel(activeGoal) }}</p>
              <template v-if="activeGoal.actual !== null">
                <div class="goal-values"><b>{{ nf.format(activeGoal.actual) }} {{ copy('خرید', 'orders') }}</b><span>{{ copy('هدف', 'Goal') }} {{ nf.format(activeGoal.target) }}</span></div>
                <progress :value="Math.min(activeGoal.actual, activeGoal.target)" :max="activeGoal.target" :aria-label="copy('پیشرفت هدف فروش', 'Sales goal progress')" />
              </template>
              <p v-else class="commerce-caption">{{ copy('عملکرد این هدف هنوز قابل محاسبه نیست.', 'Goal progress is unavailable for this month.') }}</p>
            </template>
            <template v-else>
              <p class="commerce-caption">{{ copy('برای ماه‌های این بازه هدف فروش ثبت نشده است.', 'There is no sales goal for the selected months.') }}</p>
              <NuxtLink class="goal-link" to="/marketing">{{ copy('هدف‌های فروش در مارکتینگ', 'Sales goals in Marketing') }}</NuxtLink>
            </template>
          </article>
        </div>
      </div>

      <div class="commerce-breakdown">
        <article class="card commerce-widget">
          <h4>{{ copy('سهم خرید و رزرو بر اساس نوع کسب‌وکار', 'Purchase and booking share by business type') }}</h4>
          <div v-if="total" class="category-chart">
            <div class="category-ring" :style="{ background: gradient }" aria-hidden="true">
              <div><b class="tabular">{{ nf.format(total) }}</b><span>{{ copy('مجموع', 'Total') }}</span></div>
            </div>
            <ul class="category-legend">
              <li v-for="(item, index) in report.categories" :key="item.kind">
                <i :style="{ backgroundColor: colors[index] }" aria-hidden="true" />
                <span>{{ kindName(item.kind) }}</span>
                <strong class="tabular" :title="nf.format(item.count)">{{ share.format(item.count / total) }}</strong>
              </li>
            </ul>
          </div>
          <p v-else class="commerce-caption category-empty">
            {{ report.complete ? copy('خرید یا رزروی در این بازه ثبت نشده است.', 'No purchases or bookings were recorded in this period.') : copy('برای محاسبهٔ سهم گروه‌ها، پوشش کامل داده لازم است.', 'A complete data set is required to calculate category shares.') }}
          </p>
        </article>
        <article class="card commerce-widget">
          <h4>{{ stackedName }}</h4>
          <OverviewCommerceTrend :periods="report.periods" :label="stackedName" :period-label="periodLabel" :categories="categorySeries" />
        </article>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { KIND_LABEL, type VendorKindName } from '~/composables/useBusiness'
import type { OverviewCommerceReport } from '../../shared/marketing/overviewCommerce'
import { marketingRequestError } from '../../shared/marketing/sourceErrors'

const ui = useLocale()
const copy = (fa: string, en: string) => ui.language.value === 'fa' ? fa : en
const trendName = computed(() => copy('روند درآمد خالص و تعداد خرید', 'Net revenue and paid orders over time'))
const stackedName = computed(() => copy('درآمد خالص به تفکیک نوع کسب‌وکار', 'Net revenue by business type'))
const nf = ui.numberFormatter()
const percent = ui.numberFormatter({ style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' })
const share = ui.numberFormatter({ style: 'percent', maximumFractionDigits: 1 })
const days = ref('30')
const groupBy = ref('week')
const rangeOptions = computed(() => [7, 30, 90].map(value => ({
  value: String(value), label: nf.format(value) + copy(' روز اخیر', ' trailing days'), raw: true,
})))
const groupOptions = computed(() => [
  { value: 'day', label: copy('روزانه', 'Daily'), raw: true },
  { value: 'week', label: copy('هفتگی', 'Weekly'), raw: true },
  { value: 'month', label: copy('ماه میلادی', 'Calendar month (Gregorian)'), raw: true },
])

const report = shallowRef<OverviewCommerceReport | null>(null)
const loading = ref(true)
const error = ref('')
let pending: AbortController | undefined

async function load() {
  pending?.abort()
  const request = new AbortController()
  pending = request
  loading.value = true
  error.value = ''
  report.value = null
  try {
    const result = await $fetch<OverviewCommerceReport>('/api/analytics/overview-commerce', {
      query: { days: days.value, groupBy: groupBy.value }, signal: request.signal,
    })
    if (request.signal.aborted) return
    report.value = result
    goalId.value = goals.value[0]?.id ?? ''
  } catch (cause) {
    if (!request.signal.aborted) {
      error.value = ui.language.value === 'fa' ? marketingRequestError(cause) : 'Commerce data could not be loaded. Try again.'
    }
  } finally {
    if (pending === request && !request.signal.aborted) loading.value = false
  }
}

const dayFormat = ui.dateFormatter({ month: 'short', day: 'numeric' })
const monthFormat = ui.dateFormatter({ calendar: 'gregory', year: 'numeric', month: 'short' })
const formatDay = (key: string) => dayFormat.format(new Date(key + 'T12:00:00+03:30'))
const formatMonth = (key: string) => monthFormat.format(new Date(key + '-01T12:00:00+03:30'))
const periodLabel = (key: string) => key.length === 7 ? formatMonth(key) : formatDay(key)
const money = (amount: number | null) => amount === null ? copy('داده در دسترس نیست', 'Data unavailable') : nf.format(amount)
const kindName = (kind: string) => Object.hasOwn(KIND_LABEL, kind)
  ? ui.t(KIND_LABEL[kind as VendorKindName]) : copy('نامشخص', 'Unknown')
const goalId = ref('')
const goals = computed(() => [...(report.value?.goals ?? [])].sort((a, b) => b.month.localeCompare(a.month)))
const activeGoal = computed(() => goals.value.find(item => item.id === goalId.value) ?? goals.value[0])
function goalLabel(goal: OverviewCommerceReport['goals'][number]) {
  return [goal.campaign || goal.source, formatMonth(goal.month)].filter(Boolean).join(' · ')
}
const goalOptions = computed(() => goals.value.map(goal => ({ value: goal.id, label: goalLabel(goal), raw: true })))

const colors = ['#9789e1', '#52b7bf', '#ff8a3d', '#4e9be0', '#e3bd68', '#c980aa', '#a1b78a']
const categorySeries = computed(() => (report.value?.categories ?? []).map((item, index) => ({
  key: item.kind, label: kindName(item.kind), color: colors[index] ?? '#a1b78a',
})))
const total = computed(() => report.value?.categories.reduce((sum, item) => sum + item.count, 0) ?? 0)
const gradient = computed(() => {
  if (!total.value || !report.value) return ''
  if (report.value.categories.length === 1) return colors[0]
  let start = 0
  const stops = report.value.categories.map((item, index) => {
    const end = start + item.count / total.value * 100
    const slice = colors[index] + ' ' + start + '% ' + end + '%'
    start = end
    return slice
  })
  return 'conic-gradient(' + stops.join(', ') + ')'
})

watch([days, groupBy], load)
onMounted(load)
onBeforeUnmount(() => pending?.abort())
</script>

<style scoped>
.commerce { display: grid; gap: 12px; min-inline-size: 0; }
.commerce-header, .commerce-filters { display: flex; flex-wrap: wrap; gap: 8px 14px; }
.commerce-header { align-items: end; justify-content: space-between; }
.commerce-header h3 { font-size: var(--t-title-2); font-weight: 650; }
.commerce-header p { margin-block-start: 4px; font-size: var(--t-footnote); color: var(--label-2); }
.commerce-filters label { display: grid; gap: 3px; min-inline-size: min(100%, 138px); font-size: var(--t-footnote); color: var(--label-2); }
.commerce-primary, .commerce-breakdown { display: grid; gap: 12px; }
.commerce-primary { grid-template-columns: minmax(0, 2.3fr) minmax(210px, 1fr); }
.commerce-breakdown { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.commerce-side { display: grid; gap: 12px; grid-template-rows: auto 1fr; }
.commerce-widget { display: grid; align-content: start; gap: 10px; min-inline-size: 0; padding: 14px; border-radius: 14px; background: var(--surface-1); }
.commerce-widget h4 { font-size: var(--t-headline); line-height: 1.55; font-weight: 650; }
.commerce-caption, .comparison, .goal-values { font-size: var(--t-footnote); line-height: 1.6; color: var(--label-2); }
.revenue-value { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; }
.revenue-value strong { font-size: clamp(1.15rem, 2.1vw, 2.15rem); font-weight: 650; overflow-wrap: anywhere; }
.revenue-value span { font-size: var(--t-footnote); color: var(--label-2); }
.comparison.positive { color: var(--ok); }
.comparison.negative { color: #ff9b94; }
.goal-values { display: flex; justify-content: space-between; gap: 5px; flex-wrap: wrap; }
progress { inline-size: 100%; block-size: 11px; accent-color: var(--tint); }
.goal-link { font-size: var(--t-footnote); color: var(--tint-text); text-decoration: underline; text-underline-offset: 4px; }
.category-chart { display: grid; grid-template-columns: minmax(90px, 150px) minmax(0, 1fr); gap: 14px; align-items: center; padding-block: 9px; }
.category-ring { inline-size: 100%; max-inline-size: 150px; aspect-ratio: 1; border-radius: 50%; display: grid; place-items: center; justify-self: center; }
.category-ring > div { display: grid; place-content: center; text-align: center; inline-size: 62%; aspect-ratio: 1; border-radius: 50%; background: var(--surface-1); }
.category-ring b { font-size: var(--t-title-2); }
.category-ring span { font-size: var(--t-caption); color: var(--label-2); }
.category-legend { display: grid; gap: 7px; margin: 0; padding: 0; list-style: none; font-size: var(--t-footnote); }
.category-legend li { display: grid; grid-template-columns: 8px minmax(0, 1fr) auto; align-items: center; gap: 7px; }
.category-legend i { inline-size: 8px; block-size: 8px; border-radius: 50%; }
.category-empty { text-align: center; padding: 26px 6px; }
.commerce-message { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 16px; min-block-size: 76px; border-radius: 14px; font-size: var(--t-subhead); color: var(--label-2); }
.commerce-notice { padding: 8px 12px; border-radius: 8px; background: var(--tint-fill); color: var(--tint-text); font-size: var(--t-footnote); }
.commerce-button { min-block-size: 44px; padding-inline: 12px; border-radius: 8px; border: 1px solid var(--separator); background: var(--surface-2); color: var(--label); }
.commerce :is(button, a, summary):focus-visible { outline: 2px solid var(--tint); outline-offset: 2px; }
@media (max-width: 960px) {
  .commerce-primary, .commerce-breakdown { grid-template-columns: minmax(0, 1fr); }
  .commerce-side { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto; }
}
@media (max-width: 520px) { .commerce-side { grid-template-columns: minmax(0, 1fr); } }
</style>
