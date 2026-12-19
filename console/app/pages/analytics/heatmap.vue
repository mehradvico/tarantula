<template>
  <div class="data-tool">
    <header><h2>نقشهٔ کلیک و اسکرول</h2><p>تراکم کلیک در عرض و ارتفاع صفحه و عمق اسکرول ثبت‌شده را ببین.</p></header>
    <div class="actions">
      <label>بازه <select v-model.number="hours"><option v-for="period in reportPeriods" :key="period.value" :value="period.value">{{ period.label }}</option></select></label>
      <label>صفحه <select v-model="page" :disabled="!pages.length"><option value="" disabled>انتخاب صفحه</option><option v-for="item in pages" :key="item.page" :value="item.page">{{ journeyPageLabel(item.page) }} · {{ item.page }}</option></select></label>
      <label>عرض صفحه‌نمایش <select v-model="device"><option value="all">همه</option><option value="narrow">کمتر از ۷۶۸ پیکسل</option><option value="wide">۷۶۸ پیکسل و بیشتر</option></select></label>
      <button type="button" class="tool-button" :disabled="loading" @click="reloadPages">تازه‌سازی</button>
    </div>
    <p v-if="loading" role="status">در حال دریافت نقشه…</p>
    <template v-else-if="problem"><p class="failure" role="alert">{{ behaviorError(problem) }}</p><NuxtLink class="tool-button" to="/bi?view=health">سلامت اتصال‌ها</NuxtLink></template>
    <p v-else-if="!pages.length">در این بازه رویداد کلیک یا اسکرول برای صفحه‌ای ثبت نشده است.</p>
    <div v-else-if="report" class="split heat-layout">
      <section class="card panel" aria-labelledby="click-map">
        <h3 id="click-map">تراکم کلیک</h3>
        <p>{{ numbers.format(report.plottedClicks) }} کلیک دارای مختصات از {{ numbers.format(report.clicks) }} کلیک ثبت‌شده</p>
        <template v-if="report.plottedClicks">
          <div class="grid" dir="ltr" :style="{ '--columns': report.gridSize }" aria-hidden="true">
            <div v-for="(cell, index) in grid" :key="index" :class="{ bright: cell / hottest > 0.45 }" :style="{ '--intensity': cell ? 0.26 + 0.74 * cell / hottest : 0 }">{{ cell ? numbers.format(cell) : '' }}</div>
          </div>
          <details><summary>جدول خانه‌های دارای کلیک</summary><table><thead><tr><th>ردیف از بالا</th><th>ستون از چپ</th><th>کلیک</th></tr></thead><tbody><tr v-for="cell in report.cells" :key="`${cell.row}-${cell.column}`"><td>{{ numbers.format(cell.row + 1) }}</td><td>{{ numbers.format(cell.column + 1) }}</td><td>{{ numbers.format(cell.clicks) }}</td></tr></tbody></table></details>
          <p>بالای جدول، بالای صفحه است. مختصات هر کلیک بر اندازهٔ همان صفحه تقسیم شده‌اند.</p>
        </template>
        <p v-else>کلیک قابل نمایش روی نقشه برای این فیلتر ثبت نشده است.</p>
      </section>
      <section class="card panel" aria-labelledby="scroll-map">
        <h3 id="scroll-map">عمق اسکرول</h3>
        <p>نشست‌هایی که به هر عمق از صفحه رسیده‌اند. هر نشست در هر عمق یک بار شمرده می‌شود.</p>
        <dl class="scroll"><div v-for="point in report.scroll" :key="point.depth"><dt>{{ numbers.format(point.depth) }}٪ ارتفاع صفحه</dt><dd>{{ numbers.format(point.sessions) }} نشست</dd></div></dl>
        <p v-if="device !== 'all'">رویدادهای قدیمی بدون عرض ثبت‌شده در این فیلتر نمایش داده نمی‌شوند.</p>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { behaviorError, reportPeriods, type HeatmapReport } from '~/utils/behavior'
import { numbers } from '~/utils/dashboard'
import { journeyPageLabel } from '~/utils/journey'

definePageMeta({ title: 'نقشهٔ کلیک و اسکرول' })
const hours = ref(1)
const page = ref('')
const device = ref('all')
const { data: index, status: pageStatus, error: pageError, refresh: refreshIndex } = useAsyncData('heatmap-pages', (_, { signal }) =>
  $fetch<HeatmapReport>('/api/behavior/heatmap', { query: { hours: hours.value }, signal }), { server: false, watch: [hours] })
const pages = computed(() => index.value?.pages ?? [])
const report = shallowRef<HeatmapReport>()
const mapError = shallowRef<unknown>()
const mapLoading = ref(false)
const loading = computed(() => pageStatus.value === 'pending' || mapLoading.value)
const problem = computed(() => pageError.value ?? mapError.value)
let request: AbortController | undefined

const hottest = computed(() => Math.max(1, ...(report.value?.cells.map(cell => cell.clicks) ?? [])))
const grid = computed(() => {
  const size = report.value?.gridSize ?? 0
  const values = new Array<number>(size * size).fill(0)
  for (const cell of report.value?.cells ?? []) values[cell.row * size + cell.column] = cell.clicks
  return values
})

async function loadMap() {
  request?.abort()
  report.value = undefined
  mapError.value = undefined
  if (!page.value || pageStatus.value !== 'success') { mapLoading.value = false; return }
  const active = new AbortController()
  request = active
  mapLoading.value = true
  try {
    const data = await $fetch<HeatmapReport>('/api/behavior/heatmap', { query: { hours: hours.value, page: page.value, device: device.value }, signal: active.signal })
    if (!active.signal.aborted) report.value = data
  } catch (failure) {
    if (!active.signal.aborted) mapError.value = failure
  } finally {
    if (!active.signal.aborted) mapLoading.value = false
  }
}

watch(pages, rows => { if (!rows.some(row => row.page === page.value)) page.value = rows[0]?.page ?? '' })
watch([page, device, pageStatus], loadMap)
function reloadPages() { void refreshIndex() }
onBeforeUnmount(() => request?.abort())
</script>

<style scoped>
.data-tool .heat-layout { grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); }
.grid { display: grid; grid-template-columns: repeat(var(--columns), minmax(0, 1fr)); gap: 2px; max-inline-size: 520px; padding: 5px; border: 1px solid var(--separator-soft); border-radius: var(--r-md); }
.grid div { display: grid; min-inline-size: 0; align-items: center; justify-items: center; aspect-ratio: 1.24; background: color-mix(in srgb, #ffae67 calc(var(--intensity) * 100%), #25252c); color: #fff; font-size: clamp(.52rem, 1.4vw, .83rem); font-weight: 850; }
.grid div.bright { color: #141414; }
.scroll div { display: flex; justify-content: space-between; gap: 12px; padding: 10px 0; border-block-end: 1px solid var(--separator-soft); }
th, td { padding: 6px 12px; text-align: start; }
@media (max-width: 760px) { .data-tool .heat-layout { grid-template-columns: 1fr; } }
</style>
