<template>
  <div v-if="rows.length">
    <div class="table-scroll" tabindex="0" role="region" aria-label="جدول نتایج">
      <table>
        <thead>
          <tr>
            <th v-for="field in fields" :key="field.key" scope="col" :aria-sort="order === field.key ? (descending ? 'descending' : 'ascending') : 'none'">
              <button type="button" class="sort" @click="sort(field.key)">
                {{ field.label }} <ArrowDownUp :size="13" aria-hidden="true" />
              </button>
            </th>
            <th v-if="drill" scope="col">جزئیات</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in visible" :key="index">
            <td v-for="field in fields" :key="field.key" :class="{ number: field.numeric }">{{ format(row[field.key], field) }}</td>
            <td v-if="drill"><button type="button" class="detail" :aria-label="`مشاهده جزئیات ${format(row[fields[0]?.key ?? ''])}`" @click="emit('detail', row)">مشاهده <ChevronLeft :size="15" aria-hidden="true" /></button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="pagination">
      <span>{{ nf.format(offset + 1) }} تا {{ nf.format(offset + visible.length) }} از {{ nf.format(rows.length) }} ردیف</span>
      <div v-if="pageCount > 1">
        <button type="button" :disabled="page === 1" @click="page--">قبلی</button>
        <button type="button" :disabled="page === pageCount" @click="page++">بعدی</button>
      </div>
    </div>
  </div>
  <p v-else class="empty-result">ردیفی با این انتخاب پیدا نشد.</p>
</template>

<script setup lang="ts">
import { ArrowDownUp, ChevronLeft } from 'lucide-vue-next'
import type { AnalysisRow, Field } from '~/utils/analysis'

const props = defineProps<{ rows: AnalysisRow[]; fields: Field[]; drill?: boolean }>()
const emit = defineEmits<{ detail: [row: AnalysisRow] }>()
const page = ref(1)
const size = 15
const order = ref('')
const descending = ref(false)
const pageCount = computed(() => Math.ceil(props.rows.length / size))
const offset = computed(() => (page.value - 1) * size)

const nf = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })
const collator = new Intl.Collator('fa-IR', { numeric: true })
const sorted = computed(() => {
  if (!order.value) return props.rows
  return [...props.rows].sort((a, b) => {
    const left = a[order.value]
    const right = b[order.value]
    if (left == null) return right == null ? 0 : 1
    if (right == null) return -1
    const difference = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : collator.compare(String(left), String(right))
    return descending.value ? -difference : difference
  })
})
const visible = computed(() => sorted.value.slice(offset.value, offset.value + size))

watch(() => props.rows, () => { page.value = 1 })

function sort(key: string) {
  descending.value = order.value === key && !descending.value
  order.value = key
  page.value = 1
}

function format(value: AnalysisRow[string] | undefined, field?: Field) {
  if (value == null) return '—'
  return typeof value === 'number' ? nf.format(value) + (field?.suffix ? ` ${field.suffix}` : '') : value
}
</script>

<style scoped>
.table-scroll { overflow: auto; }
table { width: 100%; border-collapse: collapse; text-align: start; font-size: var(--t-footnote); }
th, td { padding-inline: 16px; text-align: start; white-space: nowrap; border-block-end: 1px solid var(--separator-soft); }
th { background: var(--surface-2); color: var(--label-2); font-weight: 700; }
td { padding-block: 10px; }
tbody tr:hover { background: var(--surface-2); }
.sort, .detail { display: inline-flex; min-height: var(--target); align-items: center; gap: 7px; }
.detail { color: var(--tint-text); }
.number { font-variant-numeric: tabular-nums; }
.pagination { min-height: 56px; padding: 6px 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; color: var(--label-2); font-size: var(--t-footnote); }
.pagination div { display: flex; gap: 8px; }
.pagination button { min-height: var(--target); min-width: 46px; }
button:disabled { opacity: 0.45; cursor: default; }
.empty-result { padding: 32px 16px; text-align: center; color: var(--label-2); }
</style>
