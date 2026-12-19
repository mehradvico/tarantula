<template>
 <article class="card dashboard-result">
  <header class="result-heading">
   <h3 dir="auto">{{ result.title }}</h3>
   <NuxtLink :to="reportLink" class="report-link" :aria-label="ui.t('باز کردن تحلیل {0}',[result.title])">
    <ExternalLink :size="16" aria-hidden="true" />
   </NuxtLink>
  </header>
  <p v-if="result.error" class="error" role="status">{{ ui.t(errorMessage) }}</p>
  <BiChart v-else-if="chartTable" :table="chartTable" :initial="initial">
   <template #table><BiResultTable :table="chartTable"/></template>
  </BiChart>
  <p v-else class="empty">{{ ui.language.value === 'fa' ? 'داده‌ای برای نمایش وجود ندارد.' : 'No data to display.' }}</p>
 </article>
</template>
<script setup lang="ts">
import {ExternalLink} from 'lucide-vue-next'
import type {DashboardCardResult} from '../../shared/dashboards/definition'
import type {BiTable} from '../../shared/bi/types'
import {exploreMeasureAdditive} from '../../shared/reports/marketingDatasets'
import {reportFieldName} from '../../shared/presentation/values'
const props=defineProps<{result:DashboardCardResult}>(),ui=useLocale()
const reportLink = computed(() => {
 const { kind, reportId } = props.result
 if (kind === 'model') return { path: '/bi', query: { model: reportId } }
 if (kind === 'sql') return { path: '/reports/sql', query: { query: reportId } }
 return { path: kind === 'report' ? '/reports' : '/reports/explore', query: { report: reportId } }
})
const initial=computed(()=>{
 const visualization=props.result.visualization
 return visualization ? {...visualization,dimension:props.result.table?.query.dimensions[0]} : undefined
})
const chartTable=computed<BiTable|null>(()=>{
 const {biTable,table}=props.result
 if(biTable)return biTable
 if(!table)return null
 const columns=table.columns.map(column=>({
  ...column,
  label:reportFieldName(column.id,column.label,ui.language.value),
  additive:exploreMeasureAdditive(table.query.dataset,column.id),
 }))
 return {
  columns,
  rows:table.rows.map(row=>Object.fromEntries(columns.map(({id})=>[id,row[id]==null?null:String(row[id])]))),
  truncated:table.truncated,
  generatedAt:table.generatedAt,
  groupBy:table.query.groupBy,
 }
})
const errorMessage=computed(()=>props.result.error==='dashboard_report_missing'?'تحلیل این کارت حذف شده است. داشبورد را ویرایش و گزارش دیگری انتخاب کنید.':props.result.error==='dashboard_timeout'?'زمان دریافت داشبورد تمام شد. دوباره تلاش کنید.':props.result.error==='bi_queries_busy'?'دو گزارش در حال پردازش است. کمی بعد دوباره اجرا کنید.':props.result.error==='bi_api_not_loaded'?'برای تحلیل سفارشی، API تازهٔ تارانتولا را منتشر کنید.':'گزارش در دسترس نیست. دوباره تلاش کنید؛ خطای اتصال یا محدودیت پردازش به معنی صفر بودن آمار نیست.')
</script>
<style scoped>
.dashboard-result { min-inline-size: 0; display: flex; flex-direction: column; gap: 12px; min-block-size: 164px; }
.result-heading { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-block-end: 5px; border-block-end: 1px solid var(--separator-soft); }
.dashboard-result h3 { font-weight: 650; line-height: 1.6; overflow-wrap: anywhere; }
.report-link { display: grid; place-items: center; min-inline-size: 44px; min-block-size: 44px; border-radius: 9px; color: var(--label-2); }
.report-link:hover { background: var(--surface-2); color: var(--tint-text); }
.report-link:focus-visible { outline: 2px solid var(--tint); }
</style>
