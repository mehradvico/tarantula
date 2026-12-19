<template>
  <div class="result-table">
    <div v-if="filterColumn" class="bi-actions result-filter">
      <p class="bi-hint">{{ copy('فیلتر نتیجه', 'Result filter') }} · <bdi>{{ filterLabel }}</bdi></p>
      <button class="secondary" type="button" @click="filterColumn = ''">{{ copy('پاک کردن فیلتر', 'Clear filter') }}</button>
    </div>
    <p v-if="table.truncated" class="notice" role="status">{{ c('truncated') }}</p>
    <p v-if="!filteredRows.length" class="bi-empty">{{ c('noRows') }}</p>
    <template v-else>
      <div ref="scrollArea" class="bi-result-table" tabindex="0" :aria-label="c('table')">
        <table>
          <thead>
            <tr>
              <th
                v-for="column in table.columns"
                :key="column.id"
                scope="col"
                :class="{ numeric: column.type === 'number' }"
                :aria-sort="sortColumn === column.id ? (descending ? 'descending' : 'ascending') : undefined"
              >
                <button class="sort-button" type="button" @click="changeSort(column.id)">
                  <span>{{ t(column.label) }}</span>
                  <ArrowDown v-if="sortColumn === column.id && descending" :size="14" aria-hidden="true" />
                  <ArrowUp v-else-if="sortColumn === column.id" :size="14" aria-hidden="true" />
                  <ChevronsUpDown v-else :size="14" class="unsorted" aria-hidden="true" />
                </button>
              </th>
              <th scope="col">{{ copy('جزئیات ردیف', 'Row details') }}</th>
              <th v-if="drill" scope="col">{{ c('drill') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in pageRows" :key="index" :class="{ chosen: selected === row }">
              <td v-for="column in table.columns" :key="column.id" :class="{ numeric: column.type === 'number' }">
                <span dir="auto">{{ cell(row[column.id], column) }}</span>
                <small v-if="column.type === 'path'" dir="ltr">{{ row[column.id] }}</small>
              </td>
              <td>
                <button class="secondary row-button" type="button" :aria-expanded="selected === row" @click="selected = selected === row ? null : row">
                  {{ copy('جزئیات', 'Details') }}
                </button>
              </td>
              <td v-if="drill">
                <button class="icon-button row-button" type="button" :disabled="busy" :aria-label="c('drill')" @click="$emit('drill', row)">
                  <CornerDownLeft :size="16" aria-hidden="true" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <ReportPagination :total="filteredRows.length" :page="page" :page-size="pageSize" :sizes="[25, 50, 100]" @update:page="setPage" @update:page-size="setPageSize" />
    </template>

    <section v-if="selected" class="bi-subsection bi-stack">
      <div class="section-head">
        <h3>{{ copy('جزئیات همین ردیف', 'This row in detail') }}</h3>
        <button class="secondary" type="button" @click="selected = null">{{ c('close') }}</button>
      </div>
      <dl class="row-inspector">
        <div v-for="column in table.columns" :key="column.id">
          <dt>{{ t(column.label) }}</dt>
          <dd dir="auto">{{ cell(selected[column.id], column) }}</dd>
          <button class="secondary" type="button" @click="filterOn(column.id)">{{ copy('ردیف‌های دارای همین مقدار', 'Rows with this value') }}</button>
        </div>
      </dl>
    </section>
    <p class="bi-hint">{{ c('exact') }} {{ c('nonadditive') }}</p>
  </div>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp, ChevronsUpDown, CornerDownLeft } from 'lucide-vue-next'
import { biCompare } from '../../shared/bi/arithmetic'
import type { BiTable, Cell } from '../../shared/bi/types'

const props = defineProps<{ table: BiTable; drill?: boolean; busy?: boolean }>()
defineEmits<{ drill: [row: Record<string, Cell>] }>()

const { c, t, cell, language } = useBiCopy()
const copy = (fa: string, en: string) => language.value === 'fa' ? fa : en
const scrollArea = ref<HTMLElement | null>(null)
const selected = shallowRef<Record<string, Cell> | null>(null)
const filterColumn = ref('')
const filterValue = ref<Cell>(null)
const sortColumn = ref('')
const descending = ref(false)
const filterLabel = computed(() => t(props.table.columns.find(column => column.id === filterColumn.value)?.label ?? filterColumn.value))
const filteredRows = computed(() => filterColumn.value
  ? props.table.rows.filter(row => (row[filterColumn.value] ?? null) === filterValue.value)
  : props.table.rows)

const sortedRows = computed(() => {
  const id = sortColumn.value
  const column = props.table.columns.find(column => column.id === id)
  if (!column) return filteredRows.value
  const compareText = (left: string, right: string) => left.localeCompare(right, language.value, { numeric: true })
  function sort(compare: (left: string, right: string) => number) {
    return [...filteredRows.value].sort((left, right) => {
      const a = left[id] ?? null
      const b = right[id] ?? null
      if (a === null) return b === null ? 0 : 1
      if (b === null) return -1
      return compare(a, b) * (descending.value ? -1 : 1)
    })
  }
  if (column.type === 'number') {
    try { return sort(biCompare) } catch { return sort(compareText) }
  }
  return sort(compareText)
})
const { page, pageSize, pageRows, setPage, setPageSize } = useReportPagination(sortedRows, 50)

watch(() => props.table, () => {
  filterColumn.value = ''
  sortColumn.value = ''
  selected.value = null
})
watch(pageRows, () => { selected.value = null })
watch([page, pageSize], () => {
  if (scrollArea.value) scrollArea.value.scrollTop = 0
})

function filterOn(columnId: string) {
  filterValue.value = selected.value?.[columnId] ?? null
  filterColumn.value = columnId
  selected.value = null
}

function changeSort(columnId: string) {
  descending.value = sortColumn.value === columnId && !descending.value
  sortColumn.value = columnId
}
</script>

<style scoped>
.result-table { min-inline-size: 0; display: grid; gap: 10px; }
.bi-result-table { border: 1px solid var(--separator-soft); border-radius: 9px; scrollbar-width: thin; }
.bi-result-table thead th { background: var(--surface-2); vertical-align: middle; }
.bi-result-table th:has(.sort-button) { padding-block: 0; }
.bi-result-table .numeric { text-align: end; }
.sort-button { display: inline-flex; justify-content: space-between; align-items: center; gap: 7px; min-block-size: 44px; inline-size: 100%; text-align: inherit; }
.sort-button svg { flex-shrink: 0; color: var(--tint-text); }
.sort-button .unsorted { color: var(--label-2); }
.sort-button:hover, th[aria-sort] { color: var(--tint-text); }
tbody tr:hover, tbody tr.chosen { background: var(--tint-fill); }
tbody tr:last-child td { border-block-end: 0; }
.row-button { min-block-size: 44px; white-space: nowrap; }
.result-table :is(button, .bi-result-table):focus-visible { outline: 2px solid var(--tint); outline-offset: -2px; }
.row-inspector { margin: 0; display: grid; gap: 12px; }
.row-inspector > div { display: grid; grid-template-columns: minmax(80px, 1fr) minmax(0, 3fr) auto; gap: 12px; align-items: center; border-block-start: 1px solid var(--separator-soft); padding-block: 10px; }
.row-inspector dt { font-size: 12px; color: var(--label-2); }
.row-inspector dd { margin: 0; font-size: 12px; overflow-wrap: anywhere; }
@media (max-width: 650px) {
  .row-inspector > div { grid-template-columns: 1fr; }
  .row-inspector button { justify-self: start; }
}
</style>
