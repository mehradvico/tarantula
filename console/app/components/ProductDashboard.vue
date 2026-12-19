<template>
  <div class="dash-section">
    <div class="dash-kpis">
      <article v-for="metric in metrics" :key="metric.label" class="dash-card kpi">
        <component :is="metric.icon" :size="17" aria-hidden="true" />
        <span>{{ metric.label }}</span>
        <strong>{{ numbers.format(metric.value) }}</strong>
        <small>{{ metric.hint }}</small>
      </article>
    </div>

    <div class="conversion-switch">
      <SegmentedControl v-model="flow" :options="flows" label="نوع مسیر تبدیل" />
      <p v-if="!data.booking" class="dash-note">نسخهٔ API متصل گزارش رزرو را ارائه نمی‌کند.</p>
    </div>

    <div class="dash-grid">
      <section class="dash-card conversion" aria-labelledby="conversion-title">
        <header class="dash-head">
          <div><h3 id="conversion-title">{{ booking ? 'قیف رزرو خدمات' : 'قیف خرید کالا' }}</h3><p>مراحل باید در همان نشست و به ترتیب زمان ثبت شوند.</p></div>
          <NuxtLink :to="example ? '/journey?example=1' : `/journey?hours=${hours}`">نمودار مسیر <ChevronLeft :size="16" /></NuxtLink>
        </header>
        <ol class="funnel">
          <li v-for="(row, index) in funnel" :key="row.key">
            <span class="funnel-name">{{ eventLabels[row.key] ?? row.key }}</span>
            <strong>{{ numbers.format(row.sessions) }}</strong>
            <div class="dash-bar" aria-hidden="true"><i :style="{ inlineSize: funnel[0]?.sessions ? share(row.sessions, funnel[0].sessions) : '0%' }" /></div>
            <small v-if="index && funnel[index - 1]!.sessions">ریزش {{ share(funnel[index - 1]!.sessions - row.sessions, funnel[index - 1]!.sessions) }} از مرحلهٔ قبل</small>
            <small v-else>{{ index === 0 ? 'مبدأ قیف' : 'مرحلهٔ قبل بدون نشست' }}</small>
          </li>
        </ol>
        <p v-if="!funnel[0]?.sessions" class="dash-note">رویداد شروع این قیف برای بازهٔ انتخابی ثبت نشده است.</p>
        <p class="dash-note">{{ numbers.format(recordedCompletions) }} نشست با {{ booking ? 'رویداد رزرو پرداخت‌شده' : 'رویداد خرید' }} در کل بازه. برخی از این نشست‌ها ممکن است مرحله‌های قبلی قیف را نداشته باشند.</p>
      </section>

      <section class="dash-card outcomes" aria-labelledby="outcomes-title">
        <header class="dash-head"><div><h3 id="outcomes-title">{{ booking ? 'پرداخت ناتمام رزرو' : 'پرداخت ناتمام خرید' }}</h3><p>نشانه‌های ثبت‌شده پس از شروع پرداخت</p></div></header>
        <p class="dash-note">{{ numbers.format(paymentStarts) }} شروع پرداخت · {{ numbers.format(completedPayments) }} تکمیل ثبت‌شده پس از شروع</p>
        <div v-if="outcomes.length" class="outcome-list">
          <div v-for="row in outcomes" :key="row.key">
            <span><i :class="{ unknown: row.key === 'no_signal' }" />{{ booking && row.key === 'checkout_failed' ? 'تکمیل رزرو ناموفق' : eventLabels[row.key] ?? row.key }} <small v-if="feedbackReasons.has(row.key)">به گفتهٔ کاربر</small></span>
            <strong>{{ numbers.format(row.sessions) }} <small>{{ share(row.sessions, selectedIncomplete) }}</small></strong>
          </div>
        </div>
        <p v-else class="dash-note">نشست تعیین‌تکلیف‌شده‌ای با پرداخت ناتمام در این بازه ثبت نشده است.</p>
        <p v-if="pendingPayments" class="dash-note">{{ numbers.format(pendingPayments) }} نشست اخیر هنوز ممکن است ادامه پیدا کنند.</p>
        <div v-if="prePaymentIssues.length" class="before-payment">
          <header class="dash-head"><div><h4>خطاهای ثبت‌شده پیش از پرداخت</h4><p>نشست‌هایی که به شروع پرداخت نرسیدند</p></div></header>
          <div class="outcome-list">
            <div v-for="row in prePaymentIssues" :key="row.key"><span>{{ eventLabels[row.key] ?? row.key }}</span><strong>{{ numbers.format(row.sessions) }}</strong></div>
          </div>
        </div>
      </section>

      <section class="dash-card usage-trend" aria-labelledby="usage-trend-title">
        <header class="dash-head"><div><h3 id="usage-trend-title">روند ورود تا خرید</h3><p>نشست، شروع پرداخت و خرید ثبت‌شده بر پایهٔ زمان شروع نشست</p></div></header>
        <LazyDashboardChart :option="trend" label="نمودار ناحیه‌ای نشست، شروع پرداخت و خرید به تفکیک زمان" />
        <details class="dash-details">
          <summary>جدول مقادیر روند</summary>
          <div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">زمان</th><th scope="col">نشست</th><th scope="col">شروع پرداخت</th><th scope="col">خرید</th></tr></thead>
            <tbody><tr v-for="point in data.timeline" :key="point.start"><th scope="row">{{ bucketLabel(point.start) }}</th><td>{{ numbers.format(point.sessions) }}</td><td>{{ numbers.format(point.checkouts) }}</td><td>{{ numbers.format(point.purchases) }}</td></tr></tbody>
          </table></div>
        </details>
      </section>

      <section class="dash-card geography" aria-labelledby="country-title">
        <header class="dash-head"><div><h3 id="country-title">بازدید از کدام کشورها بود؟</h3><p>کشور ثبت‌شده در رویداد نشست</p></div></header>
        <LazyDashboardChart v-if="knownCountries.length" class="map" :option="map" countries label="نقشهٔ تعداد نشست به تفکیک کشور" />
        <p v-else class="dash-note">کشوری برای نشست‌های این بازه ثبت نشده است.</p>
        <details v-if="data.countries.length" class="dash-details">
          <summary>جدول کشورها و مقادیر نامشخص</summary>
          <div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">کشور</th><th scope="col">نشست</th><th scope="col">سهم</th></tr></thead>
            <tbody><tr v-for="row in data.countries" :key="row.key"><th scope="row">{{ countryLabel(row.key) }}</th><td>{{ numbers.format(row.sessions) }}</td><td>{{ share(row.sessions, data.sessions) }}</td></tr></tbody>
          </table></div>
        </details>
      </section>

      <section class="dash-card feature-usage" aria-labelledby="feature-title">
        <header class="dash-head"><div><h3 id="feature-title">از چه قابلیت‌هایی استفاده شد؟</h3><p>مقایسهٔ نشست‌های دارای خرید ثبت‌شده و نشست‌های بدون خرید ثبت‌شده</p></div></header>
        <div class="dash-table-wrap" tabindex="0" role="region" aria-label="جدول مقایسهٔ استفاده از قابلیت‌ها">
          <table class="dash-table matrix">
            <thead><tr><th scope="col" rowspan="2">قابلیت</th><th scope="colgroup" colspan="2">دارای خرید</th><th scope="colgroup" colspan="2">بدون خرید ثبت‌شده</th></tr>
            <tr><th scope="col">استفاده ثبت شد</th><th scope="col">استفاده ثبت نشد</th><th scope="col">استفاده ثبت شد</th><th scope="col">استفاده ثبت نشد</th></tr></thead>
            <tbody>
              <tr v-for="feature in data.features" :key="feature.key">
                <th scope="row">{{ eventLabels[feature.key] }}</th>
                <template v-for="(group, index) in [{ used: feature.purchasing, total: data.purchases }, { used: feature.nonPurchasing, total: data.sessions - data.purchases }]" :key="index">
                  <td :style="heat(group.used, group.total)"><strong>{{ numbers.format(group.used) }}</strong> <small>{{ share(group.used, group.total) }}</small></td>
                  <td><strong>{{ numbers.format(group.total - group.used) }}</strong> <small>{{ share(group.total - group.used, group.total) }}</small></td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="dash-note">مقایسه در سطح نشست است. «استفاده ثبت نشد» یعنی رویداد متناظر در آن نشست دیده نشده است.</p>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Activity, ChevronLeft, CircleAlert, CreditCard, ShoppingBag } from 'lucide-vue-next'
import type { EChartsOption } from 'echarts'
import { compact, countryLabel, dates, eventLabels, hourDates, numbers, share, type ProductAnalytics } from '~/utils/dashboard'

const props = defineProps<{ data: ProductAnalytics; hours: number; example?: boolean }>()
const feedbackReasons = new Set(['shipping_cost', 'price', 'delivery_time', 'payment_method', 'changed_mind', 'other_feedback'])
const incomplete = computed(() => props.data.checkoutOutcomes.reduce((sum, row) => sum + row.sessions, 0))
const flow = ref<'purchase' | 'booking'>('purchase')
const flows = computed<{ label: string; value: typeof flow.value }[]>(() => props.data.booking
  ? [{ label: 'خرید کالا', value: 'purchase' }, { label: 'رزرو خدمات', value: 'booking' }]
  : [{ label: 'خرید کالا', value: 'purchase' }])
const booking = computed(() => flow.value === 'booking' ? props.data.booking : undefined)
const funnel = computed(() => booking.value?.funnel ?? props.data.funnel)
const outcomes = computed(() => booking.value?.outcomes ?? props.data.checkoutOutcomes)
const prePaymentIssues = computed(() => booking.value?.prePaymentIssues ?? props.data.preCheckoutIssues ?? [])
const selectedIncomplete = computed(() => outcomes.value.reduce((sum, row) => sum + row.sessions, 0))
const paymentStarts = computed(() => booking.value?.paymentStarts ?? props.data.checkouts)
const completedPayments = computed(() => booking.value?.completedPayments ?? props.data.checkoutPurchases)
const pendingPayments = computed(() => booking.value?.pendingPayments ?? props.data.pendingCheckouts)
const recordedCompletions = computed(() => booking.value?.paidBookings ?? props.data.purchases)
const metrics = computed(() => [
  { label: 'نشست‌های مشاهده‌شده', value: props.data.sessions, hint: 'بازدید یا استفادهٔ ثبت‌شده', icon: Activity },
  { label: 'شروع پرداخت', value: props.data.checkouts, hint: `${share(props.data.checkouts, props.data.sessions)} از نشست‌ها`, icon: CreditCard },
  { label: 'نشست دارای خرید', value: props.data.purchases, hint: `${share(props.data.purchases, props.data.sessions)} تبدیل ثبت‌شده`, icon: ShoppingBag },
  { label: 'پرداخت ناتمام', value: incomplete.value, hint: 'نشست پایان‌یافته پس از شروع پرداخت', icon: CircleAlert },
])
const bucketLabel = (stamp: string) => (props.hours <= 24 && !props.example ? hourDates : dates).format(new Date(stamp))
const heat = (used: number, total: number) => ({ backgroundColor: `rgba(65, 189, 169, ${total ? (used / total) * 0.26 : 0})` })

const trend = computed<EChartsOption>(() => ({
  color: ['#ffad65', '#61d8b8', '#a8a0f4'],
  grid: { top: 34, bottom: 26, left: 44, right: 16 },
  legend: { textStyle: { color: '#b3bcca' }, top: 0 },
  tooltip: { trigger: 'axis', valueFormatter: value => numbers.format(Number(value)) },
  xAxis: { type: 'category', boundaryGap: false, data: props.data.timeline.map(row => bucketLabel(row.start)), axisLabel: { color: '#aeb8c7', hideOverlap: true } },
  yAxis: { type: 'value', minInterval: 1, axisLabel: { color: '#aeb8c7', formatter: value => compact.format(Number(value)) }, splitLine: { lineStyle: { color: '#28303c' } } },
  series: [
    { type: 'line', name: 'نشست', data: props.data.timeline.map(row => row.sessions), showSymbol: false, areaStyle: { opacity: 0.16 } },
    { type: 'line', name: 'پرداخت', data: props.data.timeline.map(row => row.checkouts), showSymbol: false, areaStyle: { opacity: 0.12 } },
    { type: 'line', name: 'خرید', data: props.data.timeline.map(row => row.purchases), showSymbol: false },
  ],
}))

const knownCountries = computed(() => props.data.countries.filter(row => row.key !== 'unknown'))
const map = computed<EChartsOption>(() => ({
  tooltip: {
    trigger: 'item',
    formatter: params => {
      const item = Array.isArray(params) ? params[0] : params
      return item ? `${countryLabel(item.name)}<br>${typeof item.value === 'number' && Number.isFinite(item.value) ? numbers.format(item.value) : '—'} نشست` : ''
    },
  },
  visualMap: { min: 1, max: Math.max(2, ...knownCountries.value.map(row => row.sessions)), show: false, inRange: { color: ['#35676a', '#61d8b8', '#d2f5b5'] } },
  series: [{ type: 'map', map: 'dashboard-countries', data: knownCountries.value.map(row => ({ name: row.key, value: row.sessions })), roam: false,
    layoutCenter: ['50%', '50%'], layoutSize: '99%', itemStyle: { areaColor: '#253243', borderColor: '#121925' },
    emphasis: { label: { show: false }, itemStyle: { areaColor: '#ffad65' } },
  }],
}))
</script>

<style scoped>
.kpi { display: grid; grid-template-columns: 1fr auto; gap: 7px; padding: 14px; }
.kpi svg { grid-column: 2; grid-row: 1; color: var(--dashboard-accent); }
.kpi span { grid-column: 1; grid-row: 1; font-size: .82rem; color: var(--dashboard-muted); }
.kpi strong, .kpi small { grid-column: 1 / -1; }
.kpi strong { font-size: 1.8rem; font-variant-numeric: tabular-nums; }
.kpi small { color: var(--dashboard-muted); font-size: .76rem; }
.conversion, .usage-trend { grid-column: span 7; }
.outcomes, .geography { grid-column: span 5; }
.feature-usage { grid-column: 1 / -1; }
.conversion-switch { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.before-payment { border-block-start: 1px solid var(--dashboard-border); margin-block-start: 8px; }
.before-payment h4 { font-size: .85rem; }
.funnel { list-style: none; margin: 0; padding: 0 15px; }
.funnel li { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: 5px 10px; align-items: center; padding: 8px 0; border-block-end: 1px solid var(--dashboard-border); }
.funnel li > strong { color: var(--dashboard-accent); }
.funnel li > small { grid-column: 2; color: var(--dashboard-muted); font-size: .72rem; }
.funnel li > .dash-bar { grid-column: 1; }
.funnel-name { font-size: .84rem; }
.outcome-list { padding: 0 15px; }
.outcome-list > div { display: flex; justify-content: space-between; gap: 8px; align-items: center; padding: 10px 0; border-block-end: 1px solid var(--dashboard-border); font-size: .83rem; }
.outcome-list span { display: inline-flex; gap: 7px; align-items: center; }
.outcome-list i { inline-size: 7px; block-size: 7px; flex-shrink: 0; border-radius: 50%; background: #e48a79; }
.outcome-list i.unknown { background: #8d99af; }
.outcome-list strong { white-space: nowrap; }
.outcome-list small, .matrix small { color: var(--dashboard-muted); margin-inline-start: 4px; font-size: .75rem; }
.matrix { min-inline-size: 570px; }
@media (max-width: 860px) {
  .conversion, .usage-trend, .outcomes, .geography { grid-column: 1 / -1; }
}
</style>
