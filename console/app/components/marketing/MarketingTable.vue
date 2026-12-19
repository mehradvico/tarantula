<template>
  <div class="marketing-table">
    <p v-if="!rows.length" class="empty">{{ empty || 'برای این انتخاب، داده‌ای ثبت نشده است.' }}</p>
    <template v-else>
      <div class="scroll" tabindex="0" :aria-label="caption">
        <table>
          <caption>{{ caption }}</caption>
          <thead><tr><th v-for="column in columns" :key="column.key" :class="{ numeric: column.kind !== 'text' }" scope="col">{{ column.label }}</th></tr></thead>
          <tbody><tr v-for="(row, index) in visible" :key="String(row.id ?? row.key ?? index)">
            <td v-for="(column, columnIndex) in columns" :key="column.key" :class="{ numeric: column.kind !== 'text', negative: column.kind !== 'text' && typeof row[column.key] === 'number' && Number(row[column.key]) < 0 }">
              <button v-if="interactive && columnIndex === 0" type="button" @click="$emit('select', row)">{{ format(row[column.key], column.kind) }}</button>
              <span v-else>{{ format(row[column.key], column.kind) }}</span><small v-if="displayCode(row[column.key])" class="cell-code" dir="ltr">{{ displayCode(row[column.key]) }}</small>
            </td>
          </tr></tbody>
        </table>
      </div>
      <div v-if="rows.length > pageSize" class="pagination">
        <button type="button" :disabled="page === 0" @click="page--">صفحه قبل</button>
        <span aria-live="polite">{{ nf.format(page + 1) }} / {{ nf.format(Math.ceil(rows.length / pageSize)) }} · {{ nf.format(rows.length) }} ردیف</span>
        <button type="button" :disabled="(page + 1) * pageSize >= rows.length" @click="page++">صفحه بعد</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
export interface MarketingColumn { key: string; label: string; kind?: 'text' | 'number' | 'money' | 'percent' | 'ratio' }
const props = defineProps<{ caption: string; columns: MarketingColumn[]; rows: object[]; empty?: string; interactive?: boolean }>()
defineEmits<{ select: [row: Record<string, unknown>] }>()
const page = ref(0)
const pageSize = 25
const nf = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })
const visible = computed(() => props.rows.slice(page.value * pageSize, (page.value + 1) * pageSize) as Record<string, unknown>[])
watch(() => props.rows, () => { page.value = 0 })
function displayCode(value: unknown): string { return value && typeof value === 'object' && 'displayName' in value && 'code' in value ? String(value.code ?? '') : '' }
function format(value: unknown, kind: MarketingColumn['kind']) {
  if (value && typeof value === 'object' && 'displayName' in value) return String(value.displayName)

  if (value === null || value === undefined || value === '') return 'نامشخص'
  if (kind === 'text' || typeof value !== 'number') return String(value)
  if (!Number.isFinite(value)) return 'نامشخص'
  return `${nf.format(kind === 'percent' ? value * 100 : value)}${kind === 'percent' ? '٪' : kind === 'money' ? ' تومان' : kind === 'ratio' ? '×' : ''}`
}
</script>

<style scoped>
.marketing-table { min-inline-size: 0; }
.scroll { overflow: auto; max-block-size: 540px; border-radius: var(--r-sm); }
table { border-collapse: collapse; inline-size: 100%; font-size: var(--t-subhead); white-space: nowrap; }
caption { text-align: start; color: var(--label-2); padding-block: 8px 14px; }
th, td { text-align: start; padding: 12px; border-block-end: 1px solid var(--separator-soft); }
th { position: sticky; inset-block-start: 0; background: var(--surface-2); font-weight: 700; z-index: 1; }
.numeric { font-variant-numeric: tabular-nums; }
.negative { color: var(--bad); }
button { font: inherit; min-block-size: 44px; padding-inline: 12px; border: 1px solid var(--separator); border-radius: var(--r-sm); background: var(--surface-2); color: var(--label); cursor: pointer; }
td button { border-color: transparent; background: transparent; color: var(--tint-text); text-align: start; padding-inline: 0; }
button:disabled { opacity: .45; cursor: default; }
:focus-visible { outline: 2px solid var(--tint); outline-offset: 3px; }
.pagination { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-block-start: 14px; font-size: var(--t-footnote); }
.empty { color: var(--label-2); padding-block: 24px; }

.scroll{border:1px solid var(--separator-soft);border-radius:10px;scrollbar-color:var(--surface-3) var(--surface-1)}caption{padding:14px 16px;font-size:12px}th,td{padding:14px 16px}th{font-size:12px;color:var(--label-2)}td.numeric,th.numeric{text-align:end;direction:ltr}tbody tr:hover{background:var(--surface-2)}td:first-child:not(.numeric){white-space:normal;min-inline-size:140px;max-inline-size:360px;line-height:1.8;overflow-wrap:anywhere}.empty{padding:30px 18px;line-height:1.9;border:1px dashed var(--separator);border-radius:10px;text-align:center}
@media print { .scroll { overflow: visible; max-block-size: none; } th { position: static; } .pagination { display: none; } }
.cell-code { display:block; color:var(--label-2); font-size:11px; font-weight:400; margin-block-start:4px; overflow-wrap:anywhere; white-space:normal; }
</style>
