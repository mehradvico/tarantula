<template>
  <div ref="host" class="chart" role="img" :aria-label="label" />
</template>

<script setup lang="ts">
import { getMap, init, registerMap, use, type EChartsType } from 'echarts/core'
import { BarChart, GaugeChart, LineChart, MapChart, PieChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsOption } from 'echarts'

const props = defineProps<{ option: EChartsOption; label: string; countries?: boolean }>()
const host = ref<HTMLDivElement>()
let chart: EChartsType | undefined
let resize: ResizeObserver | undefined
let disposed = false

use([BarChart, GaugeChart, LineChart, MapChart, PieChart, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])

function render() {
  if (!chart) return
  chart.setOption({
    textStyle: { fontFamily: 'Yekan Bakh, Tahoma, sans-serif', color: '#b3bcca' },
    animationDuration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280,
    ...props.option,
  }, { notMerge: true })
}

watch(() => props.option, render)
onMounted(async () => {
  if (props.countries && !getMap('dashboard-countries')) {
    try {
      const map = await $fetch<Parameters<typeof registerMap>[1]>('/maps/countries.json')
      if (!getMap('dashboard-countries')) registerMap('dashboard-countries', map)
    } catch {
      // The country counts remain available in the accompanying table.
      return
    }
  }
  if (disposed || !host.value) return
  chart = init(host.value)
  resize = new ResizeObserver(() => chart?.resize())
  resize.observe(host.value)
  render()
})

onBeforeUnmount(() => {
  disposed = true
  resize?.disconnect()
  chart?.dispose()
})
</script>

<style scoped>
.chart { inline-size: 100%; block-size: 245px; min-inline-size: 0; }
.chart.compact { block-size: 160px; }
.chart.map { block-size: 235px; }
</style>
