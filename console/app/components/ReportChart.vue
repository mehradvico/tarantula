<template>
  <DashboardChart :option="option" :label="label" />
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'

const props = defineProps<{
  groups: { key: string | number | null; value: number | null }[]
  view: 'chart' | 'line' | 'pie'
  label: string
}>()
const option = computed<EChartsOption>(() => {
  const data = props.groups.map(group => ({ name: String(group.key ?? 'نامشخص'), value: group.value }))
  const common = { tooltip: { renderMode: 'richText' as const }, color: ['#38bdf8', '#a78bfa', '#5eead4', '#fbbf24', '#fb7185'] }
  if (props.view === 'pie') {
    return { ...common, series: [{ type: 'pie', radius: ['36%', '67%'], stillShowZeroSum: false,
      data: data.filter(row => row.value !== null && row.value >= 0) as { name: string; value: number }[] }] }
  }
  return {
    ...common,
    grid: { containLabel: true, left: 16, right: 16, bottom: 14, top: 16 },
    xAxis: { type: 'category', data: data.map(row => row.name), axisLabel: { hideOverlap: true } },
    yAxis: { type: 'value' },
    series: [{ type: props.view === 'line' ? 'line' : 'bar', data: data.map(row => row.value ?? '-'), name: props.label }],
  }
})
</script>
