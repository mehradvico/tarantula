<template>
  <figure class="trend" :aria-label="copy('روند کاربران آنلاین', 'Online user trend')">
    <div class="trend-axis tabular" aria-hidden="true">
      <span>{{ nf.format(maximum) }}</span><span>{{ nf.format(maximum / 2) }}</span><span>{{ nf.format(0) }}</span>
    </div>
    <svg viewBox="0 0 300 112" preserveAspectRatio="none" aria-hidden="true">
      <line v-for="y in [6, 56, 106]" :key="y" x1="0" :y1="y" x2="300" :y2="y" class="gridline" vector-effect="non-scaling-stroke" />
      <polygon v-if="points.length > 1" :points="area" class="fill" />
      <polyline v-if="points.length > 1" :points="line" class="series" vector-effect="non-scaling-stroke" />
    </svg>
    <figcaption>
      <span>{{ copy('قدیمی‌ترین نمونه', 'Oldest sample') }}</span>
      <span>{{ copy('آخرین نمونه', 'Latest sample') }}</span>
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
const props = defineProps<{ values: number[] }>()
const ui = useLocale()
const nf = ui.numberFormatter()
const copy = (fa: string, en: string) => ui.language.value === 'fa' ? fa : en
const maximum = computed(() => Math.max(1, Math.ceil(Math.max(0, ...props.values) / 2)) * 2)
const points = computed(() => {
  if (props.values.length < 2) return []
  return props.values.map((value, index) => {
    const offset = index / (props.values.length - 1)
    const x = (ui.direction.value === 'rtl' ? 1 - offset : offset) * 300
    return [x, 106 - (value / maximum.value) * 100] as const
  })
})
const line = computed(() => points.value.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '))
const area = computed(() => ui.direction.value === 'rtl' ? line.value + ' 0,106 300,106' : line.value + ' 300,106 0,106')
</script>

<style scoped>
.trend { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 6px 10px; margin: 0; }
.trend-axis { display: flex; flex-direction: column; justify-content: space-between; font-size: var(--t-caption); color: var(--label-2); }
.trend svg { inline-size: 100%; block-size: 112px; display: block; }
.trend figcaption { grid-column: 2; display: flex; justify-content: space-between; gap: 10px; font-size: var(--t-caption); color: var(--label-2); }
.gridline { stroke: var(--separator); stroke-width: 1; }
.fill { fill: var(--tint-fill); }
.series { fill: none; stroke: var(--tint); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
</style>
