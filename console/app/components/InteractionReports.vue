<template>
  <div class="bi-page">
    <header class="page-head">
      <div>
        <h2><component :is="kind === 'map' ? Flame : Route" :size="20" aria-hidden="true" />{{ kind === 'map' ? say('نقشهٔ کلیک و اسکرول', 'Click and scroll map') : say('مرور نشست‌ها', 'Session activity') }}</h2>
        <p class="bi-hint">{{ kind === 'map' ? say('ببینید کلیک‌ها در کدام قسمت صفحه جمع شده‌اند و کاربران تا کجا اسکرول کرده‌اند.', 'See where clicks concentrate and how far visitors scroll.') : say('توالی رویدادهای ثبت‌شده؛ این گزارش بازپخش تصویری نیست.', 'Recorded event sequences. This report is not a visual session replay.') }}</p>
      </div>
    </header>
    <form class="card report-filters" @submit.prevent="load()">
      <label v-if="kind === 'map'" class="bi-label">
        {{ say('مسیر یا نشانی کامل صفحه', 'Page path or full URL') }}
        <input v-model.trim="page" dir="ltr" placeholder="/store" maxlength="2048" :disabled="busy" required autocomplete="off" spellcheck="false" />
      </label>
      <div class="bi-label">
        {{ say('بازه', 'Period') }}
        <SearchableSelect v-model="days" :options="periods" :label="say('بازه', 'Period')" :searchable="false" :disabled="busy" />
      </div>
      <div v-if="kind === 'map'" class="bi-label">
        {{ say('دستگاه', 'Device') }}
        <SearchableSelect v-model="device" :options="devices" :label="say('دستگاه', 'Device')" :searchable="false" :disabled="busy" />
      </div>
      <button type="submit" class="primary" :disabled="busy">
        <RefreshCw :size="15" aria-hidden="true" />{{ busy ? c('loading') : say('دریافت گزارش', 'Load report') }}
      </button>
    </form>
    <p v-if="busy" role="status" class="bi-hint">{{ c('loading') }}</p>
    <p v-if="failure" role="alert" class="error card">{{ failure }}</p>
    <HeatmapResult v-if="map" :report="map" />
 <template v-if="kind==='sessions'&&sessionReady"><section class="card bi-stack"><h3>{{ say('۵۰ نشست اخیر در بازهٔ انتخابی','Latest 50 sessions in the selected period') }}</h3><p v-if="moreSessions" class="bi-hint">{{ say('نشست‌های بیشتری وجود دارد؛ فقط ۵۰ نشست اخیر نمایش داده می‌شود.','More sessions exist. Only the latest 50 are displayed.') }}</p><ul class="bi-list"><li v-for="(row,index) in sessions" :key="row.id"><div class="bi-grow"><strong>{{ say('نشست','Session') }} {{ nf.format(index+1) }}</strong><small>{{ when(row.firstAt) }} — {{ when(row.lastAt) }} · {{ nf.format(row.events) }} {{ say('رویداد','events') }}</small></div><button class="secondary" :disabled="busy" :aria-expanded="selected===row.id" @click="load(row.id)">{{ say('مشاهدهٔ توالی','View sequence') }}</button></li></ul><p v-if="!sessions.length" class="bi-empty">{{ say('نشستی با رضایت قابل‌گزارش ثبت نشده است.','No sessions with reportable consent were recorded.') }}</p></section><section v-if="selected&&!busy&&!failure" class="card bi-stack"><h3>{{ say('رویدادهای این نشست','Session events') }}</h3><p v-if="moreEvents" class="bi-hint">{{ say('فقط ۲۰۰ رویداد نخست نمایش داده می‌شود.','Only the first 200 events are displayed.') }}</p><ol class="bi-list"><li v-for="(row,index) in events" :key="index"><span class="bi-hint">{{ when(row.at) }}</span><span class="bi-grow" :title="row.name">{{ eventTitle(row.name) }}<small v-if="row.page">{{ pageTitle(row.page) }}</small></span></li></ol><p v-if="!events.length" class="bi-empty">{{ say('رویدادی پیدا نشد.','No events found.') }}</p></section></template>
  </div>
</template>
<script setup lang="ts">
import { Flame, RefreshCw, Route } from 'lucide-vue-next'
import type { HeatmapReport } from './HeatmapResult.vue'
import { pageTitle as titleForPage } from '../utils/pageTitle'
import '~/assets/css/bi.css'

const props = defineProps<{ kind: 'map' | 'sessions' }>()
const { say, c, nf, formatDate, t } = useGrowthUi()
const { eventName: eventTitle } = useEventDisplay()
const days = ref('7'), page = ref('/'), device = ref('desktop')
const busy = ref(false), failure = ref(''), selected = ref(''), sessionReady = ref(false)
const moreSessions = ref(false), moreEvents = ref(false)
const map = shallowRef<HeatmapReport | null>(null)
const sessions = shallowRef<{ id: string; firstAt: string; lastAt: string; events: number }[]>([])
const events = shallowRef<{ at: string; name: string; page: string }[]>([])
const periods = computed(() => [7, 30].map(value => ({
  value: String(value), label: nf.format(value) + ' ' + say('روز', 'days'), raw: true,
})))
const devices = computed(() => [
  { value: 'mobile', label: say('موبایل', 'Mobile'), detail: say('کمتر از ۷۶۸ پیکسل', 'Below 768 px'), raw: true },
  { value: 'tablet', label: say('تبلت', 'Tablet'), detail: say('۷۶۸ تا ۱۱۹۹ پیکسل', '768–1199 px'), raw: true },
  { value: 'desktop', label: say('دسکتاپ', 'Desktop'), detail: say('۱۲۰۰ پیکسل و بیشتر', '1200 px and above'), raw: true },
])
const pageTitle = (value: string) => t(titleForPage(value))

function when(value: string) {
  const date = new Date(value.replace(' ', 'T') + 'Z')
  return Number.isFinite(date.getTime()) ? formatDate(date, { dateStyle: 'short', timeStyle: 'medium' }) : say('زمان نامشخص', 'Unknown time')
}

let controller: AbortController | undefined
function pageFilter(input: string) {
  const relative = input.startsWith('/') && !input.startsWith('//')
  if ((!relative && !/^https?:\/\//i.test(input)) || input.includes('\\')) return null
  try {
    const url = new URL(input, 'https://example.invalid')
    if (url.username || url.password || url.pathname.length > 500 || url.pathname.startsWith('//') || url.origin.length > 300) return null
    return { page: url.pathname, origin: relative ? '' : url.origin }
  } catch { return null }
}
async function load(session = '') {
  if (busy.value) return
  failure.value = ''
  const filter = pageFilter(page.value)
  if (props.kind === 'map' && !filter) {
    failure.value = say('یک مسیر با / یا نشانی کامل با http یا https وارد کنید.', 'Enter a path starting with / or a full HTTP or HTTPS URL.')
    return
  }
  busy.value = true
  map.value = null
  selected.value = session
  events.value = []
  if (!session) { sessions.value = []; sessionReady.value = false }
  controller = new AbortController()
  const { signal } = controller
  try {
    const endpoint = '/api/analytics/interactions'
    const query = { kind: props.kind, days: days.value }
    if (props.kind === 'map' && filter) {
      const value = await $fetch<HeatmapReport>(endpoint, { query: { ...query, ...filter, device: device.value, resolution: 'fine' }, signal })
      if (signal.aborted) return
      if (filter.origin && value.origin !== filter.origin) {
        failure.value = say('برای تفکیک دامنه، API تارانتولا را به‌روزرسانی کنید.', 'Update the Tarantula API to filter by site.')
      } else map.value = value
    } else {
      const value = await $fetch<{ sessions: typeof sessions.value; events: typeof events.value; truncated: boolean }>(endpoint, { query: { ...query, session: session || undefined }, signal })
      if (signal.aborted) return
      if (session) { events.value = value.events; moreEvents.value = value.truncated }
      else { sessions.value = value.sessions; moreSessions.value = value.truncated; sessionReady.value = true }
    }
  } catch (reason) {
    if (!signal.aborted) {
      const code = (reason as { data?: { statusMessage?: string } }).data?.statusMessage
      failure.value = code === 'interaction_api_not_loaded'
        ? say('برای دریافت این گزارش، API تارانتولا را به‌روزرسانی کنید.', 'Update the Tarantula API to load this report.')
        : say('گزارش دریافت نشد. اتصال و دسترسی را بررسی کنید و دوباره گزارش بگیرید.', 'Could not load the report. Check your connection and access, then try again.')
    }
  } finally {
    if (!signal.aborted) busy.value = false
  }
}

watch([days, page, device], () => {
  failure.value = ''
  if (props.kind === 'sessions') { sessions.value = []; events.value = []; sessionReady.value = false; selected.value = '' }
})
onMounted(() => load())
onBeforeUnmount(() => controller?.abort())
</script>

<style scoped>
.report-filters { display: flex; align-items: end; flex-wrap: wrap; gap: 14px; }
.report-filters .bi-label { flex: 1 1 145px; min-inline-size: 0; }
.report-filters label.bi-label { flex: 2 1 240px; }
.report-filters :deep(.searchable-select) { min-inline-size: 0; }
.report-filters :deep(.trigger) { min-block-size: 44px; }
@media (max-width: 660px) {
  .report-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .report-filters label, .report-filters > button { grid-column: 1 / -1; }
}
</style>
