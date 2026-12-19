<template>
  <article class="card workspace-panel">
    <header class="workspace-heading">
      <div><h3>{{ report.value.name }}</h3><p>{{ source.label }}</p></div>
      <NuxtLink class="workspace-button" :to="{ path: '/reports/explore', query: { report: report.id } }">جزئیات</NuxtLink>
    </header>
    <BusinessState v-if="state !== 'ready'" :state="state" @retry="load" />
    <TeamReportChart v-else-if="analysis.group && analysis.view !== 'table' && groups.length" :groups="chartGroups" :label="metric.label" :view="analysis.view" />
    <AnalysisTable v-else :rows="rows" :fields="fields" />
  </article>
</template>

<script setup lang="ts">
import { businessFailure, type BusinessState } from '~/composables/useBusiness'
import { fetchAnalysisData, runAnalysis, sourceRows, SOURCES, type AnalysisData, type Field } from '~/utils/analysis'
import type { SavedReport } from '~/utils/teamReports'

const props = defineProps<{ report: SavedReport }>()
const analysis = computed(() => props.report.value.analysis)
const source = computed(() => SOURCES[analysis.value.source])
const data = shallowRef<AnalysisData>({})
const state = ref<BusinessState>('loading')
const result = computed(() => runAnalysis(sourceRows(analysis.value.source, data.value), analysis.value))
const groups = computed(() => [...result.value.groups].sort((a, b) => analysis.value.group === 'day'
  ? String(a.key).localeCompare(String(b.key)) : (b.value ?? -Infinity) - (a.value ?? -Infinity)))
const chartGroups = computed(() => analysis.value.group === 'day'
  ? analysis.value.view === 'line' ? groups.value : groups.value.slice(-25)
  : groups.value.slice(0, 25))
const metric = computed<Field>(() => {
  const field = source.value.fields.find(item => item.key === analysis.value.metric)
  return { key: 'value', label: field ? `مجموع ${field.label}` : 'تعداد ردیف', numeric: true, suffix: field?.suffix }
})
const fields = computed(() => analysis.value.group ? [
  { key: 'group', label: source.value.fields.find(item => item.key === analysis.value.group)?.label ?? 'گروه' }, metric.value,
] : source.value.fields)
const rows = computed(() => analysis.value.group ? groups.value.map(row => ({ group: row.key, value: row.value })) : result.value.filtered)
let controller: AbortController | undefined
async function load() {
  controller?.abort()
  const task = new AbortController()
  controller = task
  state.value = 'loading'
  try {
    const report = await fetchAnalysisData(analysis.value.source, task.signal)
    if (!task.signal.aborted) { data.value = report; state.value = 'ready' }
  } catch (error) {
    if (!task.signal.aborted) state.value = businessFailure(error)
  }
}
onMounted(load)
onBeforeUnmount(() => controller?.abort())
</script>
