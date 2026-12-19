<template>
  <nav v-if="total" class="report-pager" :aria-label="label('صفحه‌بندی نتایج', 'Result pagination')">
    <p class="report-pager-range" aria-live="polite">
      <bdi>{{ nf.format(first) }}–{{ nf.format(last) }}</bdi>
      {{ label('از', 'of') }} {{ nf.format(total) }}
    </p>
    <div class="report-pager-controls">
      <label v-if="sizes" class="report-pager-size">
        <span>{{ label('ردیف در صفحه', 'Rows per page') }}</span>
        <select :value="pageSize" @change="changeSize">
          <option v-for="size in sizes" :key="size" :value="size">{{ nf.format(size) }}</option>
        </select>
      </label>
      <div v-if="pages > 1" class="report-pager-step">
        <button type="button" :aria-label="label('صفحهٔ قبل', 'Previous page')" :disabled="page <= 1" @click="emit('update:page', page - 1)">
          <ChevronLeft :size="18" aria-hidden="true" />
        </button>
        <span>{{ label('صفحه', 'Page') }} <bdi>{{ nf.format(page) }} / {{ nf.format(pages) }}</bdi></span>
        <button type="button" :aria-label="label('صفحهٔ بعد', 'Next page')" :disabled="page >= pages" @click="emit('update:page', page + 1)">
          <ChevronRight :size="18" aria-hidden="true" />
        </button>
      </div>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

const props = defineProps<{ total: number; page: number; pageSize: number; sizes?: readonly number[] }>()
const emit = defineEmits<{ 'update:page': [number]; 'update:pageSize': [number] }>()
const { language, numberFormatter } = useLocale()
const nf = numberFormatter()
const label = (fa: string, en: string) => language.value === 'fa' ? fa : en
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const first = computed(() => (props.page - 1) * props.pageSize + 1)
const last = computed(() => Math.min(props.page * props.pageSize, props.total))

function changeSize(event: Event) {
  emit('update:pageSize', Number((event.target as HTMLSelectElement).value))
}
</script>

<style scoped>
.report-pager, .report-pager-controls, .report-pager-size, .report-pager-step {
  display: flex;
  align-items: center;
  gap: 8px;
}
.report-pager {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 16px;
  padding-block-start: 8px;
  border-block-start: 1px solid var(--separator-soft);
  font-size: var(--t-footnote);
  color: var(--label-2);
}
.report-pager-range { margin: 0; font-variant-numeric: tabular-nums; }
.report-pager-controls { flex-wrap: wrap; gap: 4px 16px; }
.report-pager-size { min-block-size: 44px; }
.report-pager-size select, .report-pager-step button {
  min-block-size: 44px;
  min-inline-size: 44px;
  border: 1px solid var(--separator-soft);
  border-radius: 8px;
  background: var(--surface-1);
  color: var(--label);
  font: inherit;
}
.report-pager-size select { padding-inline: 7px; inline-size: auto; }
.report-pager-step button { display: grid; place-items: center; }
.report-pager-step button:hover:not(:disabled) { border-color: var(--tint); color: var(--tint-text); }
.report-pager-step button:disabled { opacity: .45; cursor: default; }
.report-pager :is(select, button):focus-visible { outline: 2px solid var(--tint); outline-offset: 2px; }
.report-pager:dir(rtl) button svg { transform: scaleX(-1); }
</style>
