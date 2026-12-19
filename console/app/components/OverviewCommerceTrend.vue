<template>
  <figure class="commerce-trend">
    <figcaption class="trend-legend">
      <template v-if="categories">
        <span v-for="category in categories" :key="category.key"><i class="swatch" :style="{ backgroundColor: category.color }" />{{ category.label }}</span>
        <span>{{ copy('تومان', 'toman') }}</span>
      </template>
      <template v-else>
        <span><i class="swatch purchase" />{{ copy('خرید قطعی', 'Paid orders') }}</span>
        <span><i class="swatch revenue" />{{ copy('درآمد خالص (تومان)', 'Net revenue (toman)') }}</span>
      </template>
    </figcaption>
    <p v-if="!hasData" class="trend-empty">{{ copy('دادهٔ نمودار برای این بازه در دسترس نیست.', 'Chart data is unavailable for this period.') }}</p>
    <template v-else>
      <div class="trend-scroll">
        <svg viewBox="0 0 640 230" role="img" :aria-label="label" dir="ltr">
          <g v-for="tick in primaryAxis.ticks" :key="tick" class="count-tick" :class="{ zero: tick === 0 }">
            <line :x1="left" :x2="right" :y1="primaryY(tick)" :y2="primaryY(tick)" />
            <text :x="left - 9" :y="primaryY(tick) + 4" text-anchor="end">{{ compact.format(tick) }}</text>
          </g>
          <g v-if="!categories && revenuePoints.length" class="money-tick">
            <text v-for="tick in revenueAxis.ticks" :key="tick" :x="right + 8" :y="revenueY(tick) + 4">{{ compact.format(tick) }}</text>
            <line v-if="revenueAxis.min < 0" :x1="left" :x2="right" :y1="revenueY(0)" :y2="revenueY(0)" />
          </g>
          <g v-for="(item, index) in periods" :key="item.key">
            <template v-if="categories">
              <rect v-for="segment in stacks[index]?.segments" :key="segment.key" :fill="segment.color"
                :x="pointX(index) - barWidth / 2" :y="primaryY(segment.high)" :width="barWidth" :height="primaryY(segment.low) - primaryY(segment.high)" />
            </template>
            <rect v-else-if="item.purchases !== null" class="purchase" :x="pointX(index) - barWidth / 2" :y="primaryY(item.purchases)"
              :width="barWidth" :height="bottom - primaryY(item.purchases)" rx="2" />
            <text v-if="index % labelStep === 0" class="period-label" :x="pointX(index)" :y="bottom + 23" text-anchor="middle">{{ periodLabel(item.key) }}</text>
          </g>
          <template v-if="!categories">
            <path :d="line" class="revenue-line" vector-effect="non-scaling-stroke" />
            <circle v-for="point in revenuePoints" :key="point.index" :cx="pointX(point.index)" :cy="revenueY(point.amount)" :r="periods.length > 30 ? 1.8 : 3" class="revenue-point" />
          </template>
          <rect v-for="(item, index) in periods" :key="item.key + '-hit'" class="period-hit" :x="left + index * slot" :y="top" :width="slot" :height="bottom - top">
            <title>{{ tooltip(item) }}</title>
          </rect>
        </svg>
      </div>
      <p v-if="!categories && !revenuePoints.length" class="trend-caption">
        {{ copy('مبلغ درآمد در این بازه در دسترس نیست.', 'Revenue amounts are unavailable for this period.') }}
      </p>
      <details class="trend-data">
        <summary>{{ copy('مقادیر دقیق', 'Exact values') }}</summary>
        <div class="trend-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ copy('بازه', 'Period') }}</th>
                <template v-if="categories"><th v-for="category in categories" :key="category.key" scope="col">{{ category.label }}</th></template>
                <template v-else><th scope="col">{{ copy('خرید', 'Orders') }}</th><th scope="col">{{ copy('رزرو', 'Bookings') }}</th></template>
                <th scope="col">{{ copy('درآمد ثبت‌شده (تومان)', 'Recorded revenue (toman)') }}</th>
                <th v-if="hasMissingRevenue" scope="col">{{ copy('پرداخت بدون مبلغ', 'Payments without amount') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in periods" :key="item.key">
                <th scope="row">{{ periodLabel(item.key) }}</th>
                <template v-if="categories"><td v-for="category in categories" :key="category.key">{{ format(amount(item, category.key)) }}</td></template>
                <template v-else><td>{{ format(item.purchases) }}</td><td>{{ format(item.bookings) }}</td></template>
                <td>{{ format(item.revenue) }}</td>
                <td v-if="hasMissingRevenue">{{ format(item.missingRevenue) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
  </figure>
</template>

<script setup lang="ts">
import type { CommercePeriod } from '../../shared/marketing/overviewCommerce'

const props = defineProps<{
  periods: CommercePeriod[]
  label: string
  periodLabel: (key: string) => string
  categories?: { key: string; label: string; color: string }[]
}>()
const ui = useLocale()
const copy = (fa: string, en: string) => ui.language.value === 'fa' ? fa : en
const nf = ui.numberFormatter()
const compact = ui.numberFormatter({ notation: 'compact', maximumFractionDigits: 1 })
const format = (value: number | null) => value === null ? '—' : nf.format(value)
const amount = (item: CommercePeriod, key: string) => {
  if (item.revenueByKind === null) return null
  const value = item.revenueByKind[key]
  return value === undefined ? 0 : value
}
const hasMissingRevenue = computed(() => props.periods.some(item => item.missingRevenue))
const left = 55, right = 568, top = 14, bottom = 196
const slot = computed(() => (right - left) / Math.max(1, props.periods.length))
const barWidth = computed(() => Math.min(34, slot.value * 0.58))
const pointX = (index: number) => left + (index + 0.5) * slot.value
const labelStep = computed(() => Math.max(1, Math.ceil(props.periods.length / 6)))

function axisStep(maximum: number) {
  const target = Math.max(1, maximum / 4)
  const order = 10 ** Math.floor(Math.log10(target))
  return Math.ceil(target / order) * order
}

function axis(values: number[]) {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const step = axisStep(high - low)
  const min = Math.floor(low / step) * step
  const max = Math.max(min + step, Math.ceil(high / step) * step)
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, index) => min + index * step)
  return { min, max, ticks }
}
const y = (value: number, scale: ReturnType<typeof axis>) =>
  bottom - (value - scale.min) / (scale.max - scale.min) * (bottom - top)

const stacks = computed(() => props.periods.map(item => {
  let positive = 0
  let negative = 0
  const segments = (props.categories ?? []).map(category => {
    const value = amount(item, category.key) ?? 0
    if (value < 0) {
      const high = negative
      negative += value
      return { ...category, low: negative, high }
    }
    const low = positive
    positive += value
    return { ...category, low, high: positive }
  })
  return { segments, positive, negative }
}))
const primaryAxis = computed(() => axis(props.categories
  ? stacks.value.flatMap(item => [item.positive, item.negative])
  : props.periods.map(item => item.purchases ?? 0)))
const primaryY = (value: number) => y(value, primaryAxis.value)
const revenuePoints = computed(() => props.periods.flatMap((item, index) =>
  item.revenue === null ? [] : [{ index, amount: item.revenue }]))
const hasData = computed(() => props.periods.some(item => props.categories
  ? item.revenueByKind !== null : item.purchases !== null || item.revenue !== null))
const revenueAxis = computed(() => axis(revenuePoints.value.map(item => item.amount)))
const revenueY = (value: number) => y(value, revenueAxis.value)
const line = computed(() => revenuePoints.value.map((point, index, points) => {
  const command = points[index - 1]?.index === point.index - 1 ? 'L' : 'M'
  return command + pointX(point.index) + ',' + revenueY(point.amount)
}).join(' '))

function tooltip(item: CommercePeriod) {
  const values = props.categories
    ? props.categories.map(category => category.label + ' ' + format(amount(item, category.key)))
    : [copy('خرید', 'Orders') + ' ' + format(item.purchases)]
  if (item.missingRevenue) values.push(copy('بدون مبلغ', 'Without amount') + ' ' + format(item.missingRevenue))
  return [props.periodLabel(item.key), ...values, copy('درآمد', 'Revenue') + ' ' + format(item.revenue)].join(' · ')
}
</script>

<style scoped>
.commerce-trend { margin: 0; min-inline-size: 0; display: grid; gap: 10px; }
.trend-legend { display: flex; align-items: center; flex-wrap: wrap; gap: 7px 16px; color: var(--label-2); font-size: var(--t-footnote); }
.trend-legend span { display: inline-flex; align-items: center; gap: 6px; }
.swatch { inline-size: 9px; block-size: 9px; border-radius: 50%; background: var(--series-color); }
.purchase { --series-color: #9789e1; fill: var(--series-color); }
.revenue { --series-color: var(--tint-text); }
.trend-scroll { min-inline-size: 0; overflow-x: auto; }
svg { display: block; inline-size: 100%; min-inline-size: 350px; }
.trend-scroll svg text { font-size: 11px; font-variant-numeric: tabular-nums; fill: var(--label-2); }
.count-tick line { stroke: var(--separator); stroke-width: 1; }
.count-tick.zero line { stroke: var(--label-4); }
.money-tick text { fill: var(--tint-text); }
.money-tick line { stroke: var(--tint-text); stroke-opacity: .6; stroke-dasharray: 4 4; }
.revenue-line { fill: none; stroke: var(--tint-text); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.revenue-point { fill: var(--tint-text); }
.period-hit { fill: transparent; }
.period-hit:hover { fill: rgb(255 255 255 / .06); }
.trend-empty { min-block-size: 108px; display: grid; place-items: center; color: var(--label-2); font-size: var(--t-subhead); text-align: center; }
.trend-caption { color: var(--label-2); font-size: var(--t-footnote); }
.trend-data summary { font-size: var(--t-footnote); cursor: pointer; min-block-size: 32px; color: var(--label-2); }
.trend-data table { inline-size: 100%; min-inline-size: 310px; border-collapse: collapse; font-size: var(--t-footnote); }
.trend-data :is(th, td) { text-align: start; padding: 8px; border-block-end: 1px solid var(--separator-soft); }
.trend-data td { font-variant-numeric: tabular-nums; }
</style>
