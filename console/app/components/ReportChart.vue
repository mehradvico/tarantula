<template>
 <BiChart v-if="table.query.dataset.startsWith('marketing_')||!['table','bar','line'].includes(visualization.kind)" :table="biTable" :initial="visualization" :controls="false" :group-by="table.query.groupBy"/>
 <figure v-else-if="visualization.kind!=='table'" class="report-chart" :aria-label="ui.t('{0} بر اساس {1}',[fieldName(metric?.id??'',metric?.label),fieldName(group?.id??'',group?.label)])">
  <figcaption>{{ ui.t('{0} بر اساس {1}',[fieldName(metric?.id??'',metric?.label),fieldName(group?.id??'',group?.label)]) }}</figcaption>
  <ol v-if="visualization.kind==='bar'" class="bars">
   <li v-for="(bar,index) in bars" :key="index"><span class="bar-label" :title="bar.label">{{ label(bar.label) }}</span><span class="track" aria-hidden="true"><i :style="{inlineSize:`${bar.ratio*100}%`}" /></span><span class="bar-value">{{ nf.format(bar.value) }}</span></li>
  </ol>
  <template v-else>
   <svg class="line-chart" viewBox="0 0 600 180" role="img" :aria-label="ui.t('روند زمانی؛ مقادیر دقیق در جدول گزارش در دسترس‌اند.')">
    <line x1="24" x2="576" y1="156" y2="156" class="baseline" />
    <path v-for="(path,index) in line.paths" :key="index" :d="path" class="series" />
    <circle v-for="point in line.points" :key="point.label" :cx="point.x" :cy="point.y" r="3" class="point"><title>{{ label(point.label) }}: {{ nf.format(point.value) }}</title></circle>
   </svg>
   <div v-if="line.points.length" class="axis" dir="ltr"><span>{{ label(line.points[0]!.label) }}</span><span>{{ label(line.points.at(-1)!.label) }}</span></div>
  </template>
  <p class="hint">{{ ui.t(visualization.kind==='bar'?'نمودار حداکثر ۵۰ ردیف جدول را مقایسه می‌کند؛ طول میله نسبت به بزرگ‌ترین مقدار است.':'بازه‌های بدون ردیف به هم متصل نمی‌شوند؛ نبود داده، صفر فرض نمی‌شود.') }}</p>
 </figure>
</template>
<script setup lang="ts">
import {barSeries,lineSeries} from '../../shared/reports/charts'
import type {ExploreTable,Visualization} from '../../shared/reports/exploration'
const props=defineProps<{table:ExploreTable;visualization:Visualization}>(),ui=useLocale(),nf=ui.numberFormatter()
const {fieldName,dimensionName}=useReportDisplay(()=>props.table)
const dimension=computed(()=>props.table.query.dimensions[0]??''),group=computed(()=>props.table.columns.find(column=>column.id===dimension.value)),metric=computed(()=>props.table.columns.find(column=>column.id===props.visualization.measure))
const biTable=computed(()=>({columns:props.table.columns.map(column=>({...column,label:fieldName(column.id,column.label)})),rows:props.table.rows.map(row=>Object.fromEntries(props.table.columns.map(column=>[column.id,row[column.id]===null?null:column.type==='number'||column.type==='date'?String(row[column.id]??''):dimensionName(column.id,String(row[column.id]??''),column.type,row)]))),truncated:props.table.truncated,generatedAt:props.table.generatedAt,visualization:props.visualization}))
const bars=computed(()=>barSeries(props.table.rows,dimension.value,props.visualization.measure)),line=computed(()=>lineSeries(props.table.rows,dimension.value,props.visualization.measure,props.table.query.groupBy??'day'))
function label(value:string){if(group.value?.type==='date')return ui.formatDate(new Date(value+'T12:00:00+03:30'),{month:'short',day:'numeric'});return dimensionName(dimension.value,value,group.value?.type)}
</script>
<style scoped>
.report-chart{margin:20px 0 8px;min-inline-size:0;}.report-chart figcaption{font-size:12px;font-weight:500;margin-block-end:16px;color:var(--label-2);}.bars{list-style:none;padding:0;margin:0;display:grid;gap:14px;}.bars li{display:grid;grid-template-columns:minmax(90px,1fr) minmax(40px,2fr) max-content;align-items:center;gap:14px;font-size:12px;}.bar-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.track{block-size:8px;border-radius:3px;background:var(--surface-2);overflow:hidden;}.track i{display:block;block-size:100%;background:var(--tint);border-radius:3px;}.bar-value{font-variant-numeric:tabular-nums;min-inline-size:40px;text-align:end;color:var(--label-2);}.line-chart{inline-size:100%;max-block-size:260px;overflow:visible;direction:ltr;}.series{fill:none;stroke:var(--tint);stroke-width:2;vector-effect:non-scaling-stroke;}.point{fill:var(--tint);}.baseline{stroke:var(--separator-soft);stroke-width:1;}.axis{display:flex;justify-content:space-between;padding-inline:4%;font-size:11px;color:var(--label-2);}.report-chart .hint{margin-block-start:14px;}@media(max-width:480px){.bars li{gap:10px;grid-template-columns:minmax(80px,1fr) minmax(40px,1fr) max-content;}}
</style>
