<template>
  <div class="page">
    <header class="intro">
      <div>
        <h2 class="large-title">{{ $t("تحلیل رویدادها") }}</h2>
        <p class="sub">{{ $t("رفتار بازدیدکنندگان در روزهای گذشته") }}</p>
      </div>
      <div class="controls">
        <div class="period" :aria-label="$t(&quot;بازه زمانی&quot;)">
          <button v-for="option in [7, 30]" :key="option" type="button"
            :class="{ active: days === option }" :aria-pressed="days === option"
            @click="days = option">{{ $t('{0} روز', [nf.format(option)]) }}</button>
        </div>
        <div class="page-filter">
          <span>{{ $t("صفحه") }}</span>
          <SearchableSelect v-model="page" :label="$t(&quot;صفحه&quot;)" :placeholder="$t(&quot;همهٔ صفحه‌ها&quot;)"
            :search-placeholder="$t(&quot;جست‌وجوی صفحه…&quot;)" :empty-text="$t(&quot;صفحه‌ای پیدا نشد.&quot;)"
            :options="pageOptions" :disabled="!baseReport || !baseReport.topPages.length" />
        </div>
      </div>
    </header>

    <div v-if="state === 'loading' && !report" class="card message" role="status">{{ $t("در حال دریافت گزارش…") }}</div>
    <div v-else-if="state === 'error' && !report" class="card message" role="alert">
      <span>{{ $t(errorMessage) }}</span>
      <button type="button" class="retry" @click="loadBase">{{ $t("تلاش دوباره") }}</button>
    </div>

    <template v-if="report">
      <div v-if="state === 'error'" class="notice" role="alert">{{ $t(errorMessage) }} <button type="button" @click="reload">{{ $t("تلاش دوباره") }}</button></div>
      <div class="kpis" :aria-busy="state === 'loading'">
        <div class="card kpi"><span class="label">{{ $t("بازدیدکنندگان") }}</span><strong class="value tabular">{{ $t(nf.format(report.users)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("نشست‌ها") }}</span><strong class="value tabular">{{ $t(nf.format(report.sessions)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("بازدید صفحه") }}</span><strong class="value tabular">{{ $t(nf.format(report.pageViews)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("رویدادها") }}</span><strong class="value tabular">{{ $t(nf.format(report.events)) }}</strong></div>
      </div>

      <section class="card trend" aria-labelledby="trend-heading">
        <div class="section-head">
          <div>
            <h3 id="trend-heading" class="card-title">{{ $t("روند روزانه") }}</h3>
            <p class="hint">{{ $t("روزها بر اساس زمان تهران") }}</p>
          </div>
          <SearchableSelect v-model="metricSelection" :label="$t(&quot;شاخص نمودار&quot;)" :options="metricOptions"
            :searchable="false" max-height="200px" />
        </div>
        <div v-if="report.events" class="chart" role="img" :aria-label="$t(`روند روزانهٔ ${$t(metricLabels[metric])} در ${nf.format(days)} روز`)">
          <div v-for="(item, index) in report.daily" :key="item.day" class="chart-col"
            :title="$t(`${dayLabel(item.day)}: ${nf.format(item[metric])}`)">
            <span class="chart-value tabular">{{ $t(item[metric] ? nf.format(item[metric]) : '') }}</span>
            <div class="bar-track"><i :style="{ height: `${item[metric] ? Math.max(4, item[metric] / chartMax * 100) : 0}%` }" /></div>
            <span class="day-label">{{ $t(days === 7 || index % 5 === 0 || index === report.daily.length - 1 ? dayLabel(item.day) : '') }}</span>
          </div>
        </div>
        <p v-else class="empty">{{ $t("در این بازه رویدادی ثبت نشده است.") }}</p>
      </section>

      <div class="details">
        <section class="card" aria-labelledby="pages-heading">
          <h3 id="pages-heading" class="card-title">{{ $t("صفحه‌های پربازدید") }}</h3>
          <p v-if="!report.topPages.length" class="empty">{{ $t("بازدید صفحه‌ای ثبت نشده است.") }}</p>
          <ol v-else class="rank-list">
            <li v-for="item in report.topPages" :key="item.path">
              <div class="rank-row"><span>{{ $t(pageTitle(item.path)) }}</span><span class="tabular">{{ $t(nf.format(item.pageViews)) }}</span></div>
              <div class="rank-bar"><i :style="{ width: `${item.pageViews / maxPageViews * 100}%` }" /></div>
            </li>
          </ol>
        </section>
        <section class="card" aria-labelledby="events-heading">
          <h3 id="events-heading" class="card-title">{{ $t("نوع رویدادها") }}</h3>
          <p v-if="!report.eventTypes.length" class="empty">{{ $t("رویدادی ثبت نشده است.") }}</p>
          <ol v-else class="rank-list">
            <li v-for="item in report.eventTypes" :key="item.name">
              <div class="rank-row"><span :title="item.name">{{ eventTitle(item.name) }}</span><span class="tabular">{{ $t(nf.format(item.count)) }}</span></div>
              <div class="rank-bar"><i :style="{ width: `${item.count / maxEventCount * 100}%` }" /></div>
            </li>
          </ol>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { pageTitle } from '~/utils/pageTitle'
const localeUi = useLocale()


interface Day { day: string; users: number; sessions: number; pageViews: number; events: number }
interface Report {
  days: number
  page: string | null
  users: number
  sessions: number
  pageViews: number
  events: number
  daily: Day[]
  topPages: { path: string; pageViews: number; users: number }[]
  eventTypes: { name: string; count: number }[]
}
type Metric = 'users' | 'sessions' | 'pageViews' | 'events'

definePageMeta({ title: 'تحلیل رویدادها' })

const nf = localeUi.numberFormatter()
const dateFormat = localeUi.dateFormatter({ month: 'short', day: 'numeric', timeZone: 'Asia/Tehran' })
const days = ref(7)
const page = ref('')
const metric = ref<Metric>('pageViews')
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('گزارش در دسترس نیست.')
const baseReport = ref<Report | null>(null)
const report = ref<Report | null>(null)
let requestId = 0

const metricLabels: Record<Metric, string> = {
  users: 'بازدیدکنندگان', sessions: 'نشست‌ها', pageViews: 'بازدید صفحه', events: 'رویدادها',
}
const metricOptions = (Object.entries(metricLabels) as [Metric, string][]).map(([value, label]) => ({ value, label }))
const metricSelection = computed({
  get: () => metric.value,
  set: (value: string) => { if (value in metricLabels) metric.value = value as Metric },
})
const { eventName: eventTitle } = useEventDisplay()
const dayLabel = (day: string) => dateFormat.format(new Date(`${day}T12:00:00Z`))
const chartMax = computed(() => Math.max(1, ...(report.value?.daily.map(item => item[metric.value]) ?? [1])))
const maxPageViews = computed(() => Math.max(1, report.value?.topPages[0]?.pageViews ?? 1))
const maxEventCount = computed(() => Math.max(1, report.value?.eventTypes[0]?.count ?? 1))
const pageOptions = computed(() => [
  { value: '', label: 'همهٔ صفحه‌ها' },
  ...(baseReport.value?.topPages.map(item => ({
    value: item.path,
    label: pageTitle(item.path),
    detail: nf.format(item.pageViews),
    searchText: item.path,
  })) ?? []),
])

async function loadBase() {
  const id = ++requestId
  state.value = 'loading'
  report.value = null
  baseReport.value = null
  try {
    const data = await $fetch<Report>('/api/analytics/events', { query: { days: days.value } })
    if (id !== requestId) return
    baseReport.value = data
    report.value = data
    state.value = 'ready'
  } catch (error) {
    if (id !== requestId) return
    const err = error as { statusCode?: number; statusMessage?: string; data?: { statusMessage?: string } }
    if (err.statusCode === 401) { await navigateTo('/login'); return }
    errorMessage.value = err.data?.statusMessage === 'analytics_api_not_loaded' || err.statusMessage === 'analytics_api_not_loaded'
      ? 'نسخهٔ در حال اجرای API هنوز گزارش رویدادها را ندارد.'
      : 'گزارش در دسترس نیست.'
    state.value = 'error'
  }
}

async function loadPage(path: string) {
  const id = ++requestId
  state.value = 'loading'
  try {
    const data = await $fetch<Report>('/api/analytics/events', { query: { days: days.value, page: path } })
    if (id !== requestId) return
    report.value = data
    state.value = 'ready'
  } catch (error) {
    if (id !== requestId) return
    const err = error as { statusCode?: number; statusMessage?: string; data?: { statusMessage?: string } }
    if (err.statusCode === 401) { await navigateTo('/login'); return }
    errorMessage.value = err.data?.statusMessage === 'analytics_api_not_loaded' || err.statusMessage === 'analytics_api_not_loaded'
      ? 'نسخهٔ در حال اجرای API هنوز گزارش رویدادها را ندارد.'
      : 'گزارش در دسترس نیست.'
    state.value = 'error'
  }
}

function reload() { return page.value ? loadPage(page.value) : loadBase() }

watch(days, () => { page.value = ''; void loadBase() })
watch(page, value => {
  if (value) void loadPage(value)
  else if (baseReport.value) { ++requestId; report.value = baseReport.value; state.value = 'ready' }
})
onMounted(loadBase)
</script>

<style scoped>
.page { max-width: 1180px; margin-inline: auto; display: grid; gap: 16px; }
.intro, .section-head, .controls, .rank-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.intro { flex-wrap: wrap; margin-bottom: 4px; }
.large-title { font-size: var(--t-large-title); font-weight: 600; line-height: 1.2; }
.sub { margin-top: 4px; color: var(--label-2); font-size: var(--t-callout); }
.controls { flex-wrap: wrap; justify-content: flex-start; }
.period { display: flex; padding: 3px; border: 1px solid var(--separator-soft); border-radius: 10px; }
.period button { border: 0; border-radius: 7px; background: none; color: var(--label-2); padding: 6px 11px; font: inherit; font-size: var(--t-subhead); cursor: pointer; }
.period button.active { background: var(--tint); color: #111; }
.page-filter { display: flex; align-items: center; gap: 8px; color: var(--label-2); font-size: var(--t-subhead); }
select { min-width: 130px; max-width: 190px; border: 1px solid var(--separator-soft); border-radius: 8px; background: var(--card-bg, #222); color: var(--label-1, #fff); padding: 7px 9px; font: inherit; font-size: var(--t-subhead); }
.card { padding: 20px; }
.card-title { font-size: var(--t-headline); font-weight: 600; }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.kpi { display: grid; gap: 8px; }
.label { color: var(--label-2); font-size: var(--t-subhead); }
.value { color: var(--tint); font-size: 1.75rem; font-weight: 600; line-height: 1.1; }
.hint, .empty { color: var(--label-3); font-size: var(--t-footnote); }
.hint { margin-top: 4px; }
.empty { padding-block: 24px; text-align: center; }
.chart { display: flex; align-items: stretch; gap: 4px; height: 205px; margin-top: 20px; }
.chart-col { min-width: 0; flex: 1; display: flex; flex-direction: column; align-items: center; gap: 5px; }
.chart-value { min-height: 16px; color: var(--label-3); font-size: var(--t-caption); white-space: nowrap; }
.bar-track { flex: 1; width: 100%; display: flex; align-items: flex-end; }
.bar-track i { display: block; width: 100%; min-width: 2px; border-radius: 3px 3px 0 0; background: var(--tint); }
.day-label { height: 18px; color: var(--label-3); font-size: var(--t-caption); white-space: nowrap; }
.details { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.details .card { min-width: 0; }
.rank-list { margin: 16px 0 0; padding: 0; list-style: none; display: grid; gap: 15px; }
.rank-row { font-size: var(--t-callout); }
.rank-row span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rank-row span:last-child { color: var(--tint-text); font-weight: 600; }
.rank-bar { margin-top: 7px; height: 5px; overflow: hidden; border-radius: 3px; background: rgb(255 255 255 / 0.08); }
.rank-bar i { display: block; height: 100%; background: var(--tint); }
.message { display: flex; justify-content: space-between; align-items: center; color: var(--label-2); font-size: var(--t-callout); }
.retry, .notice button { border: 0; background: none; color: var(--tint); font: inherit; cursor: pointer; }
.notice { color: var(--label-2); font-size: var(--t-footnote); }
@media (max-width: 900px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .details { grid-template-columns: 1fr; } }
@media (max-width: 600px) { .card { padding: 16px; } .kpis { gap: 10px; } .chart { gap: 2px; } .chart-value { display: none; } .day-label { font-size: 10px; } .controls { width: 100%; } }
</style>
