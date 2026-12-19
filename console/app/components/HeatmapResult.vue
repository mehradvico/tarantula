<template>
  <section class="card heat-panel" :aria-label="say('تراکم کلیک', 'Click density')">
    <header class="heat-header">
      <div>
        <h3>{{ t(pageTitle(report.page)) }}</h3>
        <p class="scope"><bdi dir="ltr">{{ (report.origin || '') + report.page }}</bdi><template v-if="!report.origin"><span>·</span>{{ say('همهٔ دامنه‌ها', 'All sites') }}</template><span>·</span>{{ deviceName }}<span>·</span>{{ nf.format(report.days) }} {{ say('روز اخیر', 'days') }}</p>
      </div>
      <p class="click-total"><strong>{{ nf.format(total) }}</strong> {{ say('کلیک روی نقشه', 'mapped clicks') }}</p>
    </header>

    <template v-if="total">
      <div class="map-body">
        <div class="plot-column">
          <div class="plot-heading">
            <h4>{{ say('تراکم کلیک', 'Click density') }}</h4>
            <div v-if="canGroup" class="resolution" role="group" :aria-label="say('جزئیات نقشه', 'Map detail')">
              <button type="button" :aria-pressed="grouped" @click="setGrouped(true)">{{ say('نمای کلی', 'Overview') }}</button>
              <button type="button" :aria-pressed="!grouped" @click="setGrouped(false)">{{ say('نمای دقیق', 'Fine detail') }}</button>
            </div>
          </div>
          <div class="axes" dir="ltr">
            <div class="x-axis" aria-hidden="true"><span v-for="tick in ticks" :key="tick">{{ percent.format(tick / 100) }}</span></div>
            <div class="y-axis" aria-hidden="true"><span v-for="tick in ticks" :key="tick">{{ percent.format(tick / 100) }}</span></div>
            <svg class="plot" :class="{ narrow: report.device === 'mobile' }" :viewBox="'0 0 ' + columns + ' ' + rows"
              preserveAspectRatio="none" tabindex="0" role="group"
              :aria-label="say('نقشهٔ کلیک؛ با کلیدهای جهت‌نما خانه را انتخاب کنید.', 'Click map. Use the arrow keys to select a cell.')"
              @click="pickPoint" @keydown="moveSelection">
              <rect v-for="cell in cells" :key="cell.y * columns + cell.x" :x="cell.x" :y="cell.y" width="1" height="1"
                fill="var(--tint)" :fill-opacity="opacity(cell.count)" stroke="var(--surface-2)" stroke-width=".4" vector-effect="non-scaling-stroke" />
              <g class="guides" aria-hidden="true">
                <template v-for="tick in ticks.slice(1, -1)" :key="tick">
                  <line :x1="columns * tick / 100" :x2="columns * tick / 100" y1="0" :y2="rows" />
                  <line :y1="rows * tick / 100" :y2="rows * tick / 100" x1="0" :x2="columns" />
                </template>
              </g>
              <g v-if="active" aria-hidden="true" fill="none">
                <rect :x="active.x" :y="active.y" width="1" height="1" stroke="#151515" stroke-width="4" vector-effect="non-scaling-stroke" />
                <rect :x="active.x" :y="active.y" width="1" height="1" stroke="white" stroke-width="2" vector-effect="non-scaling-stroke" />
              </g>
            </svg>
          </div>
          <div class="plot-meta">
            <span>{{ nf.format(columns) }} {{ say('ستون', 'columns') }} · {{ nf.format(rows) }} {{ say('ردیف', 'rows') }}</span>
            <div class="legend" :title="say('شدت رنگ بر اساس لگاریتم تعداد کلیک‌هاست.', 'Colour intensity uses a logarithmic click scale.')">
              <span>{{ say('کلیک در خانه', 'Clicks per cell') }}</span>
              <span class="legend-scale" dir="ltr">
                <template v-if="peak > 1">{{ nf.format(1) }}<i aria-hidden="true"></i></template>
                <i v-else class="solid" aria-hidden="true"></i>{{ nf.format(peak) }}
              </span>
            </div>
          </div>
          <p v-if="active" class="readout" role="status" aria-atomic="true">
            <strong>{{ position(active) }}</strong><span>{{ nf.format(active.count) }} {{ say('کلیک', 'clicks') }} · {{ share(active.count) }} {{ say('از کل', 'of total') }}</span>
          </p>
        </div>

        <aside class="hotspots">
          <h4>{{ say('پرتکرارترین ناحیه‌ها', 'Most clicked areas') }}</h4>
          <ol>
            <li v-for="(cell, index) in ranked.slice(0, 5)" :key="cell.y * columns + cell.x">
              <button type="button" :aria-pressed="cell.x === active?.x && cell.y === active?.y" @click="selection = cell">
                <span class="rank">{{ nf.format(index + 1) }}</span>
                <span class="spot-name">{{ position(cell) }}<small>{{ share(cell.count) }} {{ say('از کل کلیک‌ها', 'of mapped clicks') }}</small></span>
                <strong>{{ nf.format(cell.count) }}</strong>
              </button>
            </li>
          </ol>
          <p class="bi-hint">{{ say('ستون‌ها از چپ و ردیف‌ها از بالای صفحه شمرده می‌شوند. موقعیت‌ها نسبت به ابعاد کامل صفحه‌اند و ممکن است چیدمان صفحه بین بازدیدها تغییر کرده باشد.', 'Columns start at the left, rows at the top. Positions use the full page dimensions. Page layouts may vary between visits.') }}</p>
        </aside>
      </div>
      <details class="coordinate-table" @toggle="tableOpen = ($event.currentTarget as HTMLDetailsElement).open">
        <summary><ChevronDown :size="15" aria-hidden="true" />{{ say('جدول ناحیه‌های دارای کلیک', 'Table of clicked areas') }} <span>({{ nf.format(cells.length) }})</span></summary>
        <div v-if="tableOpen" class="bi-result-table" tabindex="0" :aria-label="say('جدول مختصات', 'Coordinate table')" role="region">
          <table><thead><tr><th scope="col">{{ say('ردیف', 'Row') }}</th><th scope="col">{{ say('ستون', 'Column') }}</th><th scope="col">{{ say('کلیک', 'Clicks') }}</th><th scope="col">{{ say('سهم از کل', 'Share') }}</th></tr></thead>
            <tbody><tr v-for="cell in ranked" :key="cell.y * columns + cell.x"><td>{{ nf.format(cell.y + 1) }}</td><td>{{ nf.format(cell.x + 1) }}</td><td>{{ nf.format(cell.count) }}</td><td>{{ share(cell.count) }}</td></tr></tbody>
          </table>
        </div>
      </details>
    </template>
    <p v-else class="bi-empty">{{ say('برای این مسیر، دستگاه و بازه کلیکی با مختصات معتبر ثبت نشده است.', 'No clicks with valid coordinates for this path, device and period.') }}</p>
  </section>

  <section class="card scroll-panel">
    <div class="section-head"><h3>{{ say('عمق اسکرول', 'Scroll depth') }}</h3><span class="scope">{{ say('همهٔ دستگاه‌ها', 'All devices') }}</span></div>
    <template v-if="report.scroll.length">
      <p class="bi-hint">{{ say('تعداد نشست‌هایی که به هر عمق رسیده‌اند. این آمار برای همان مسیر و بازه، روی همهٔ دستگاه‌هاست.', 'Sessions reaching each depth on this path during the selected period, across all devices.') }}</p>
      <ul>
        <li v-for="row in report.scroll" :key="row.depth">
          <strong>{{ percent.format(row.depth / 100) }}</strong>
          <div class="track" aria-hidden="true"><i :style="{ inlineSize: (100 * row.sessions / maxScroll) + '%' }"></i></div>
          <span>{{ nf.format(row.sessions) }} {{ say('نشست', 'sessions') }}</span>
        </li>
      </ul>
    </template>
    <p v-else class="bi-empty">{{ say('برای این مسیر و بازه اسکرولی ثبت نشده است.', 'No scroll data for this path and period.') }}</p>
  </section>
</template>

<script lang="ts">
interface Cell { x: number; y: number; count: number }
export interface HeatmapReport {
  days: number
  page: string
  origin?: string
  device: 'mobile' | 'tablet' | 'desktop'
  columns?: number
  rows?: number
  cells: Cell[]
  scroll: { depth: number; sessions: number }[]
}
</script>

<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'
import { pageTitle } from '../utils/pageTitle'

const props = defineProps<{ report: HeatmapReport }>()
const { say, nf, t, numberFormatter } = useGrowthUi()
const percent = numberFormatter({ style: 'percent', maximumFractionDigits: 1 })
const ticks = [0, 25, 50, 75, 100]
const tableOpen = ref(false)
const grouped = ref(false)
const selection = ref<{ x: number; y: number } | null>(null)
const deviceName = computed(() => ({
  mobile: say('موبایل', 'Mobile'), tablet: say('تبلت', 'Tablet'), desktop: say('دسکتاپ', 'Desktop'),
})[props.report.device])
// Older APIs return the original 20 × 30 grid without dimension metadata.
const sourceColumns = computed(() => props.report.columns ?? 20)
const sourceRows = computed(() => props.report.rows ?? 30)
const canGroup = computed(() => sourceColumns.value === 40 && sourceRows.value === 60)
const factor = computed(() => canGroup.value && grouped.value ? 2 : 1)
const columns = computed(() => sourceColumns.value / factor.value)
const rows = computed(() => sourceRows.value / factor.value)
const bins = computed(() => {
  const result = new Map<number, Cell>()
  for (const point of props.report.cells) {
    const x = Math.floor(point.x / factor.value), y = Math.floor(point.y / factor.value)
    const key = y * columns.value + x
    const cell = result.get(key)
    if (cell) cell.count += point.count
    else result.set(key, { x, y, count: point.count })
  }
  return result
})
const cells = computed(() => Array.from(bins.value.values()))
const ranked = computed(() => [...cells.value].sort((a, b) => b.count - a.count || a.y - b.y || a.x - b.x))
const total = computed(() => props.report.cells.reduce((sum, cell) => sum + cell.count, 0))
const peak = computed(() => ranked.value[0]?.count ?? 0)
const maxScroll = computed(() => Math.max(1, ...props.report.scroll.map(row => row.sessions)))
const active = computed(() => {
  const point = selection.value ?? ranked.value[0]
  if (!point) return null
  return bins.value.get(point.y * columns.value + point.x) ?? { ...point, count: 0 }
})
function share(count: number) {
  const fraction = count / total.value
  return fraction > 0 && fraction < .001 ? say('کمتر از ', 'Under ') + percent.format(.001) : percent.format(fraction)
}
function position(cell: { x: number; y: number }) {
  return say('ردیف', 'Row') + ' ' + nf.format(cell.y + 1) + say('، ستون ', ', column ') + nf.format(cell.x + 1)
}
function opacity(count: number) {
  return peak.value <= 1 ? 1 : .30 + .70 * Math.log(count) / Math.log(peak.value)
}
function setGrouped(value: boolean) {
  if (value === grouped.value) return
  grouped.value = value
  selection.value = null
}
function pickPoint(event: MouseEvent) {
  const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  selection.value = {
    x: Math.min(columns.value - 1, Math.max(0, Math.floor((event.clientX - box.left) / box.width * columns.value))),
    y: Math.min(rows.value - 1, Math.max(0, Math.floor((event.clientY - box.top) / box.height * rows.value))),
  }
}
function moveSelection(event: KeyboardEvent) {
  const step: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }
  const offset = step[event.key], current = active.value
  if (!offset || !current) return
  event.preventDefault()
  selection.value = {
    x: Math.min(columns.value - 1, Math.max(0, current.x + offset[0])),
    y: Math.min(rows.value - 1, Math.max(0, current.y + offset[1])),
  }
}
</script>

<style scoped>
.heat-header, .plot-heading, .plot-meta, .scope, .legend, .legend-scale, .readout {
  display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px;
}
.heat-header, .plot-heading, .plot-meta, .readout { justify-content: space-between; }
.heat-header { padding-block-end: 16px; border-block-end: 1px solid var(--separator-soft); }
.heat-header > div { min-inline-size: 0; }
.heat-header h3 { font-size: var(--t-title-3); font-weight: 600; }
.scope, .legend, .plot-meta, .coordinate-table summary span { color: var(--label-2); font-size: var(--t-footnote); }
.scope { gap: 5px 8px; }
.scope bdi { overflow-wrap: anywhere; }
.click-total strong { font-size: var(--t-title-2); margin-inline-end: 4px; }
.map-body { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(205px, 1fr); gap: clamp(18px, 3vw, 40px); margin-block: 18px; }
.plot-column, .hotspots { min-inline-size: 0; }
h4 { margin: 0; font-size: var(--t-subhead); font-weight: 600; }
.plot-heading { min-block-size: 44px; }
.resolution { display: inline-flex; background: var(--surface-2); border-radius: 9px; padding: 2px; }
.resolution button { min-block-size: 44px; padding-inline: 12px; border-radius: 7px; font-size: var(--t-footnote); color: var(--label-2); }
.resolution button[aria-pressed=true] { background: var(--surface-3); color: var(--label); }
.axes { display: grid; grid-template-columns: max-content minmax(0, 1fr); grid-template-rows: max-content auto; gap: 5px 8px; margin-block: 14px 9px; }
.x-axis, .y-axis { display: flex; justify-content: space-between; color: var(--label-2); font-size: var(--t-caption); font-variant-numeric: tabular-nums; }
.x-axis { grid-column: 2; }
.y-axis { grid-column: 1; flex-direction: column; align-items: end; }
.plot { display: block; inline-size: 100%; block-size: clamp(250px, 36vw, 380px); background: var(--surface-2); outline: 1px solid var(--separator); cursor: crosshair; }
.plot.narrow { block-size: clamp(300px, 45vw, 440px); }
.plot:focus-visible, .bi-result-table:focus-visible { outline: 2px solid var(--tint-text); outline-offset: 3px; }
.guides line { stroke: var(--label-4); stroke-width: 1px; stroke-dasharray: 2 5; vector-effect: non-scaling-stroke; }
.plot-meta, .legend, .legend-scale { gap: 6px; font-variant-numeric: tabular-nums; }
.legend-scale i { inline-size: 48px; block-size: 8px; border-radius: 2px; background: linear-gradient(to right, color-mix(in srgb, var(--tint) 30%, var(--surface-2)), var(--tint)); }
.legend-scale .solid { inline-size: 10px; background: var(--tint); }
.readout { padding: 10px 12px; background: var(--surface-2); border-radius: 8px; margin-block-start: 14px; font-variant-numeric: tabular-nums; }
.readout span, .spot-name small, .rank { color: var(--label-2); }
.hotspots h4 { display: flex; align-items: center; min-block-size: 44px; }
.hotspots ol, .scroll-panel ul { list-style: none; padding: 0; margin: 0; }
.hotspots li + li { border-block-start: 1px solid var(--separator-soft); }
.hotspots button { display: grid; grid-template-columns: 2ch 1fr auto; align-items: center; gap: 10px; text-align: start; inline-size: 100%; min-block-size: 48px; padding: 8px; border-radius: 7px; font-size: var(--t-footnote); }
.hotspots button:hover, .resolution button:hover { background: var(--surface-2); color: var(--label); }
.hotspots button[aria-pressed=true] { background: var(--tint-fill); }
.spot-name small { display: block; margin-block-start: 2px; font-size: var(--t-caption); }
.hotspots .bi-hint { margin-block-start: 12px; }
.coordinate-table { border-block-start: 1px solid var(--separator-soft); }
.coordinate-table[open] summary svg { transform: rotate(180deg); }
.coordinate-table .bi-result-table { max-block-size: 360px; }
.scroll-panel .bi-hint { margin-block: 6px 10px; }
.scroll-panel li { display: grid; grid-template-columns: 5ch minmax(0, 1fr) minmax(10ch, auto); align-items: center; gap: 12px; min-block-size: 34px; font-variant-numeric: tabular-nums; font-size: var(--t-footnote); }
.scroll-panel li > span { text-align: end; }
.track { background: var(--surface-2); border-radius: 3px; overflow: hidden; }
.track i { display: block; block-size: 7px; background: var(--tint); }
@media (max-width: 820px) { .map-body { grid-template-columns: 1fr; } }
@media (max-width: 480px) { .plot-heading { gap: 8px; } .scroll-panel li { gap: 7px; } }
</style>
