<template>
  <section class="dash-section" aria-labelledby="sales-heading">
    <header class="dash-section-head">
      <div><h2 id="sales-heading">عملکرد فروش پاستیل</h2><p>تا {{ dayLabel(current.at(-1)?.day ?? data.until) }}، بر اساس روز ایجاد سفارش یا رزرو</p></div>
      <label>بازهٔ فروش <select v-model.number="days" class="dash-input" aria-label="بازهٔ فروش"><option :value="7">۷ روز کامل</option><option :value="30">۳۰ روز کامل</option><option :value="90">۹۰ روز کامل</option></select></label>
    </header>

    <div class="dash-grid">
      <section class="dash-card mini" aria-labelledby="income-title">
        <header class="dash-head"><div><h3 id="income-title">مبلغ ناخالص فروش و رزرو</h3><p>در بازهٔ انتخاب‌شده</p></div></header>
        <div class="amount"><strong>{{ numbers.format(totals.sales + totals.reservationSales) }}</strong><small>تومان</small></div>
        <p class="dash-note">{{ change ? `${change} نسبت به دورهٔ قبل` : 'برای مقایسه، دورهٔ قبل مبلغ پایه ندارد.' }}</p>
        <p class="dash-note">{{ numbers.format(totals.orders) }} سفارش، {{ numbers.format(totals.reservations) }} رزرو</p>
      </section>

      <section class="dash-card mini" aria-labelledby="share-title">
        <header class="dash-head"><div><h3 id="share-title">ترکیب تراکنش‌ها</h3><p>فروش کالا و رزرو خدمات</p></div></header>
        <LazyDashboardChart v-if="totals.orders + totals.reservations" class="compact" :option="donut" label="نمودار حلقه‌ای سهم سفارش کالا و رزرو خدمات" />
        <p v-else class="dash-note">تراکنشی در این بازه ثبت نشده است.</p>
        <div class="sales-legend"><span>کالا {{ share(totals.orders, totals.orders + totals.reservations) }}</span><span>خدمات {{ share(totals.reservations, totals.orders + totals.reservations) }}</span></div>
      </section>

      <section class="dash-card mini" aria-labelledby="rating-title">
        <header class="dash-head"><div><h3 id="rating-title">امتیاز Vendorها</h3><p>میانگین وزنی همهٔ امتیازهای موجود</p></div></header>
        <LazyDashboardChart v-if="data.vendorRating !== null" class="compact" :option="gauge" label="نشانگر میانگین امتیاز Vendorها از پنج" />
        <p v-else class="dash-note">امتیازی ثبت نشده است.</p>
        <p class="dash-note">{{ data.vendorRating !== null ? `${numbers.format(data.vendorRating)} از ۵ بر اساس ${numbers.format(data.ratingCount)} امتیاز` : '' }}</p>
      </section>

      <section class="dash-card mini" aria-labelledby="goal-title">
        <header class="dash-head"><div><h3 id="goal-title">پیشرفت هدف فروش</h3><p>هدف برای بازهٔ {{ numbers.format(days) }} روزه</p></div></header>
        <template v-if="activeGoal">
          <div class="amount"><strong>{{ share(totals.sales + totals.reservationSales, activeGoal) }}</strong></div>
          <div class="goal"><progress :value="Math.min(totals.sales + totals.reservationSales, activeGoal)" :max="activeGoal" aria-label="پیشرفت هدف فروش" /><span>{{ numbers.format(activeGoal) }} تومان</span></div>
        </template>
        <p v-else class="dash-note">برای دیدن پیشرفت، هدف این بازه را وارد کن.</p>
        <form v-if="!example" class="goal-form" @submit.prevent="saveGoal">
          <label>هدف به تومان <input v-model.number="draft" class="dash-input" type="number" min="0" max="9007199254740991" step="1" required /></label>
          <button type="submit" class="dash-button">ذخیره</button>
        </form>
        <p v-if="notice" class="dash-note" role="status">{{ notice }}</p>
      </section>

      <section class="dash-card sales-chart" aria-labelledby="sales-combo-title">
        <header class="dash-head"><div><h3 id="sales-combo-title">تعداد و مبلغ تراکنش‌ها</h3><p>ستون تعداد و خط مبلغ به تومان</p></div></header>
        <LazyDashboardChart :option="combo" label="نمودار ترکیبی تعداد تراکنش و مبلغ ناخالص در طول زمان" />
        <details class="dash-details">
          <summary>جدول مبلغ و تراکنش</summary>
          <div class="dash-table-wrap"><table class="dash-table"><thead><tr><th scope="col">شروع دوره</th><th scope="col">سفارش</th><th scope="col">رزرو</th><th scope="col">مبلغ کالا</th><th scope="col">مبلغ خدمات</th></tr></thead>
            <tbody><tr v-for="row in buckets" :key="row.day"><th scope="row">{{ dayLabel(row.day) }}</th><td>{{ numbers.format(row.orders) }}</td><td>{{ numbers.format(row.reservations) }}</td><td>{{ numbers.format(row.sales) }}</td><td>{{ numbers.format(row.reservationSales) }}</td></tr></tbody>
          </table></div>
        </details>
      </section>

      <section class="dash-card sales-chart" aria-labelledby="sales-stack-title">
        <header class="dash-head"><div><h3 id="sales-stack-title">سهم کالا و خدمات از مبلغ</h3><p>{{ days === 7 ? 'ارقام روزانه' : 'بازه‌های هفت‌روزه از ابتدای دوره' }}، به تومان</p></div></header>
        <LazyDashboardChart :option="stacked" label="نمودار میله‌ای انباشته مبلغ کالا و خدمات" />
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import { compact, dayLabel, numbers, share, type SalesDay, type SalesReport } from '~/utils/dashboard'

const props = defineProps<{ data: SalesReport; example?: boolean }>()
const days = ref(30)
const goals = ref<Record<number, number>>({})
const draft = ref<number | string>('')
const notice = ref('')
const storage = 'tarantula:sales-goals:v1'
const activeGoal = computed(() => props.example ? days.value * 31_000_000 : goals.value[days.value])
const current = computed(() => props.data.days.slice(-days.value))
const previous = computed(() => props.data.days.slice(-days.value * 2, -days.value))

function sum(rows: SalesDay[]): Omit<SalesDay, 'day'> {
  return rows.reduce((total, row) => ({
    orders: total.orders + row.orders,
    sales: total.sales + row.sales,
    reservations: total.reservations + row.reservations,
    reservationSales: total.reservationSales + row.reservationSales,
  }), { orders: 0, sales: 0, reservations: 0, reservationSales: 0 })
}

const totals = computed(() => sum(current.value))
const change = computed(() => {
  const baseline = sum(previous.value)
  const amount = baseline.sales + baseline.reservationSales
  const delta = totals.value.sales + totals.value.reservationSales - amount
  return amount > 0 ? `${delta > 0 ? '+' : ''}${share(delta, amount)}` : ''
})

const buckets = computed(() => {
  const size = days.value === 7 ? 1 : 7
  const list: SalesDay[] = []
  for (let index = 0; index < current.value.length; index += size) {
    const row = current.value[index]!
    list.push({ day: row.day, ...sum(current.value.slice(index, index + size)) })
  }
  return list
})

function fillDraft() {
  draft.value = goals.value[days.value] ?? ''
  notice.value = ''
}

function saveGoal() {
  const amount = Number(draft.value)
  if (!Number.isSafeInteger(amount) || amount < 0) return
  try {
    const entered = { ...goals.value, [days.value]: amount }
    localStorage.setItem(storage, JSON.stringify(entered))
    goals.value = entered
    notice.value = amount ? 'هدف در همین مرورگر ذخیره شد.' : 'هدف این بازه پاک شد.'
  } catch {
    notice.value = 'ذخیرهٔ هدف در مرورگر ممکن نشد.'
  }
}

onMounted(() => {
  try {
    const stored = JSON.parse(localStorage.getItem(storage) ?? '{}') as Record<number, number> | null
    goals.value = Object.fromEntries([7, 30, 90].flatMap(day => {
      const value = stored?.[day]
      return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? [[day, value]] : []
    }))
  } catch {
    goals.value = {}
  }
  fillDraft()
})
watch(days, fillDraft)

const donut = computed<EChartsOption>(() => ({
  color: ['#ffad65', '#61d8b8'],
  tooltip: { trigger: 'item', valueFormatter: value => numbers.format(Number(value)) },
  series: [{ type: 'pie', radius: ['55%', '80%'], label: { show: false },
    data: [{ name: 'سفارش کالا', value: totals.value.orders }, { name: 'رزرو خدمات', value: totals.value.reservations }],
  }],
}))

const gauge = computed<EChartsOption>(() => ({
  series: [{ type: 'gauge', min: 0, max: 5, center: ['50%', '62%'], radius: '90%',
    axisLine: { lineStyle: { width: 12, color: [[0.4, '#df867e'], [0.7, '#ecba72'], [1, '#61d8b8']] } },
    axisLabel: { show: false }, splitLine: { show: false }, axisTick: { show: false },
    pointer: { width: 5, length: '55%', itemStyle: { color: '#edf2fa' } },
    detail: { valueAnimation: false, formatter: value => numbers.format(value), color: '#edf2fa', fontSize: 24, offsetCenter: [0, '42%'] },
    data: [{ value: props.data.vendorRating ?? 0 }],
  }],
}))

const axis = { type: 'value' as const, minInterval: 1, axisLabel: { color: '#aeb8c7', formatter: (value: number) => compact.format(value) },
  splitLine: { lineStyle: { color: '#28303c' } } }
const base = computed<EChartsOption>(() => ({
  color: ['#ffad65', '#61d8b8'],
  grid: { top: 37, bottom: 31, left: 47, right: 42 },
  legend: { textStyle: { color: '#b3bcca' }, top: 0 },
  tooltip: { trigger: 'axis', valueFormatter: value => numbers.format(Number(value)) },
  xAxis: { type: 'category', data: buckets.value.map(row => dayLabel(row.day)), axisLabel: { color: '#aeb8c7', hideOverlap: true } },
}))
const combo = computed<EChartsOption>(() => ({
  ...base.value, yAxis: [axis, { ...axis, splitLine: { show: false } }],
  series: [
    { type: 'bar', name: 'تعداد', data: buckets.value.map(row => row.orders + row.reservations), barMaxWidth: 24 },
    { type: 'line', name: 'مبلغ', yAxisIndex: 1, data: buckets.value.map(row => row.sales + row.reservationSales) },
  ],
}))
const stacked = computed<EChartsOption>(() => ({
  ...base.value, yAxis: axis,
  series: [
    { type: 'bar', name: 'کالا', stack: 'sales', data: buckets.value.map(row => row.sales), barMaxWidth: 28 },
    { type: 'bar', name: 'خدمات', stack: 'sales', data: buckets.value.map(row => row.reservationSales), barMaxWidth: 28 },
  ],
}))
</script>

<style scoped>
.mini { grid-column: span 3; }
.sales-chart { grid-column: span 6; }
.amount { padding: 8px 15px; display: flex; flex-wrap: wrap; align-items: baseline; gap: 5px; }
.amount strong { font-size: clamp(1.25rem, 2.2vw, 2rem); overflow-wrap: anywhere; }
.amount small, .sales-legend, .goal span { color: var(--dashboard-muted); font-size: .78rem; }
.sales-legend { display: flex; justify-content: space-around; padding: 0 10px 12px; }
.sales-legend span:first-child { color: var(--dashboard-accent); }
.sales-legend span:last-child { color: #61d8b8; }
.goal { display: grid; gap: 5px; padding: 0 15px 9px; }
progress { inline-size: 100%; block-size: 10px; accent-color: #61d8b8; }
.goal-form { padding: 0 15px 12px; display: flex; align-items: end; gap: 6px; }
.goal-form label { display: grid; flex: 1; min-inline-size: 0; gap: 4px; font-size: .75rem; color: var(--dashboard-muted); }
.goal-form input { inline-size: 100%; min-inline-size: 0; }
@media (max-width: 1080px) { .mini { grid-column: span 6; } }
@media (max-width: 820px) { .sales-chart { grid-column: 1 / -1; } }
@media (max-width: 525px) { .mini { grid-column: 1 / -1; } }
</style>
