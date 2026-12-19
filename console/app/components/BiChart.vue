<template>
 <div class="bi-chart">
  <div v-if="$slots.table" class="bi-chart-toolbar">
   <div class="bi-chart-switch" role="group" :aria-label="language==='fa'?'نمای نتیجه':'Result view'">
    <button type="button" :aria-pressed="view==='chart'" :disabled="!availableKinds.length" @click="view='chart'"><ChartNoAxesColumn :size="15" aria-hidden="true"/>{{ language==='fa'?'نمودار':'Chart' }}</button>
    <button type="button" :aria-pressed="view==='table'" @click="view='table'"><Table2 :size="15" aria-hidden="true"/>{{ c('table') }}</button>
   </div>
   <button v-if="view==='chart'" class="bi-chart-settings" type="button" :aria-expanded="settingsOpen" @click="settingsOpen=!settingsOpen"><SlidersHorizontal :size="15" aria-hidden="true"/>{{ language==='fa'?'تنظیم نمودار':'Chart settings' }}</button>
  </div>
  <div v-if="controls!==false && (!$slots.table || view==='chart' && settingsOpen)" class="bi-fields bi-chart-controls">
   <label>{{ c('kind') }}<SearchableSelect :model-value="kind" :options="$slots.table ? availableKinds : kindOptions" :label="c('kind')" :searchable="false" @update:model-value="selectKind"/></label>
   <label>{{ c('measure') }}<SearchableSelect v-model="measure" :options="measureOptions" :label="c('measure')"/></label>
   <label v-if="kind!=='metric' && kind!=='table' && kind!=='scatter'">{{ c('dimension') }}<SearchableSelect v-model="dimension" :options="kind==='line' || kind==='area' ? dateOptions : dimensionOptions" :label="c('dimension')"/></label>
   <label v-if="kind==='scatter'">{{ language==='fa'?'محور افقی':'Horizontal axis' }}<SearchableSelect v-model="xMeasure" :options="measureOptions.filter(item=>item.value!==measure)" :label="language==='fa'?'محور افقی':'Horizontal axis'"/></label>
  </div>
  <div v-if="$slots.table" v-show="view==='table'"><slot name="table"/></div>
  <template v-if="kind!=='table' && (!$slots.table || view==='chart')">
   <p v-if="$slots.table && table.truncated" class="notice" role="status">{{ c('truncated') }}</p>
   <p v-if="!ready" class="bi-hint">{{ c('chartUnavailable') }}</p>
   <template v-else-if="kind==='metric'"><p v-if="metricValue!==null" class="bi-metric">{{ cell(metricValue,column!) }}</p><p v-else class="bi-hint">{{ c('nonadditive') }}</p></template>
   <template v-else-if="kind==='map'"><p v-if="geoLoading" class="bi-hint">{{ c('loading') }}</p><p v-else-if="!geography||!mapUnique" class="bi-hint">{{ !mapUnique?c('mapUnique'):c('chartUnavailable') }}</p><template v-else><svg viewBox="0 0 720 360" role="img" :aria-label="c('map')" class="world" dir="ltr"><path v-for="country in geography.countries" :key="country.a3" :d="country.path" :fill="mapValues.has(country.a3)?'var(--tint)':'var(--surface-2)'" :fill-opacity="mapValues.has(country.a3)?Math.max(.18,(mapValues.get(country.a3)!.number-min)/(max-min||1)):.8" stroke="var(--separator-soft)" stroke-width=".45" fill-rule="evenodd"><title>{{ language==='fa'?country.fa:country.en }} · {{ mapValues.get(country.a3)?.raw??'—' }}</title></path></svg><p v-if="unmapped" class="bi-hint">{{ c('mapUnavailable') }}</p><p class="bi-hint"><a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer">Natural Earth {{ geography.version }}</a></p></template></template>
   <template v-else-if="kind==='scatter'"><svg viewBox="0 0 720 250" class="line-chart" role="img" :aria-label="c('scatter')" dir="ltr"><line x1="20" y1="225" x2="700" y2="225" stroke="var(--separator)"/><line x1="20" y1="20" x2="20" y2="225" stroke="var(--separator)"/><circle v-for="(point,index) in scatterPoints.slice(0,200)" :key="index" :cx="point.x" :cy="point.y" r="4" fill="var(--tint)" fill-opacity=".65"><title>{{ point.label }}</title></circle></svg><p class="bi-hint">{{ language==='fa'?'مقیاس نمودار تقریبی است؛ مقادیر دقیق در جدول‌اند. حداکثر ۲۰۰ نقطه نمایش داده می‌شود.':'Chart scale is approximate; exact values remain in the table. At most 200 points are shown.' }}</p></template>
   <template v-else-if="kind==='pie'"><p v-if="points.some(point=>point.number<0)||!Number.isFinite(total)||total<=0" class="bi-hint">{{ c('chartUnavailable') }}</p><template v-else><svg viewBox="0 0 240 240" class="pie" role="img" :aria-label="c('pie')" dir="ltr"><circle v-for="(point,index) in visible" :key="index" cx="120" cy="120" r="78" fill="none" :stroke="palette[index%palette.length]" stroke-width="42" :stroke-dasharray="`${point.number/total*circumference} ${circumference}`" :stroke-dashoffset="-visible.slice(0,index).reduce((sum,item)=>sum+item.number,0)/total*circumference" transform="rotate(-90 120 120)"><title>{{ point.label }} · {{ point.raw }}</title></circle></svg><ul class="chart-legend"><li v-for="(point,index) in visible" :key="index"><i :style="{background:palette[index%palette.length]}"/><span dir="auto">{{ point.label }}</span><strong>{{ point.raw }}</strong></li></ul></template></template>
   <template v-else-if="kind==='bar'||kind==='funnel'">
    <p v-if="kind==='funnel'" class="bi-hint">{{ c('funnelNote') }}</p>
    <div class="horizontal">
     <div v-for="point in visible" :key="point.index" class="bar-row">
      <span dir="auto">{{ displayLabel(point.label) }}</span>
      <div class="bar-track" dir="ltr" aria-hidden="true"><i :style="barStyle(point.number)"/><b v-if="kind==='bar' && barMin<0" :style="{insetInlineStart:barPercent(0)+'%'}"/></div>
      <strong dir="auto">{{ point.raw }}</strong>
     </div>
    </div>
   </template>
   <template v-else>
    <svg viewBox="0 0 720 236" class="line-chart" role="img" :aria-label="`${c(kind==='area'?'area':'line')} · ${column ? t(column.label) : ''}`" dir="ltr">
     <g v-for="tick in ticks" :key="tick.y" aria-hidden="true">
      <line :x1="plot.left" :x2="plot.right" :y1="tick.y" :y2="tick.y" class="chart-grid-line"/>
      <text :x="plot.left-10" :y="tick.y+4" text-anchor="end" class="chart-axis-value">{{ tick.label }}</text>
     </g>
     <line v-if="min<0" :x1="plot.left" :x2="plot.right" :y1="scaleY(0)" :y2="scaleY(0)" class="chart-zero-line"/>
     <path v-if="kind==='area'" :d="area" fill="var(--tint)" fill-opacity=".15"/>
     <path :d="path" fill="none" stroke="var(--tint)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
     <circle v-for="(point,index) in linePoints" :key="index" :cx="point.x" :cy="point.y" r="3" class="chart-point"><title>{{ displayLabel(point.label) }} · {{ point.raw }}</title></circle>
    </svg>
    <div class="line-range" dir="ltr"><span dir="auto">{{ displayLabel(linePoints[0]?.label) }}</span><span v-if="linePoints.length>1" dir="auto">{{ displayLabel(linePoints.at(-1)?.label) }}</span></div>
   </template>
   <p v-if="points.length>12&&['bar','funnel','pie'].includes(kind)" class="bi-hint">{{ language==='fa'?'نمودار ۱۲ ردیف اول را نشان می‌دهد.':'The chart shows the first 12 rows.' }}</p>
  </template>
 </div>
</template>
<script setup lang="ts">
import '~/assets/css/bi.css'
import {ChartNoAxesColumn,SlidersHorizontal,Table2} from 'lucide-vue-next'
import type {BiTable} from '../../shared/bi/types'
import {adjacentDateBuckets} from '../../shared/reports/charts'
type Kind='table'|'bar'|'line'|'area'|'pie'|'funnel'|'map'|'metric'|'scatter'
interface Geography{version:string;countries:{id:string;a3:string;fa:string;en:string;path:string}[]}
const props=defineProps<{table:BiTable;initial?:{kind:string;measure:string;dimension?:string};controls?:boolean;groupBy?:'day'|'week'|'month'}>(),{c,t,cell,language,numberFormatter}=useBiCopy()
const slots=useSlots(),view=ref<'chart'|'table'>('table'),settingsOpen=ref(false)
const kind=ref<Kind>('table'),measure=ref(''),xMeasure=ref(''),dimension=ref(''),geography=shallowRef<Geography|null>(null),geoLoading=ref(false)
const kinds:Kind[]=['table','bar','line','area','pie','funnel','map','metric','scatter'],kindOptions=computed(()=>kinds.map(value=>({value,label:c(value),raw:true}))),measureOptions=computed(()=>props.table.columns.filter(column=>column.type==='number').map(column=>({value:column.id,label:t(column.label),raw:true}))),dimensionOptions=computed(()=>props.table.columns.filter(column=>column.type!=='number').map(column=>({value:column.id,label:t(column.label),raw:true})))
const dateOptions=computed(()=>dimensionOptions.value.filter(option=>props.table.columns.some(column=>column.id===option.value && column.type==='date')))
const availableKinds=computed(()=>kindOptions.value.filter(({value})=>{
 if(!measureOptions.value.length || value==='table')return false
 if(value==='metric')return true
 if(value==='scatter')return measureOptions.value.length>1
 if(value==='line'||value==='area')return dateOptions.value.length>0
 return dimensionOptions.value.length>0
}))
const column=computed(()=>props.table.columns.find(item=>item.id===measure.value)),dimensionColumn=computed(()=>props.table.columns.find(item=>item.id===dimension.value))
const points=computed(()=>{
 const current=column.value
 if(!current)return []
 return props.table.rows.flatMap((row,index)=>{
  const raw=row[current.id]
  if(raw===null || raw===undefined || raw==='')return []
  const number=Number(raw)
  return Number.isFinite(number)?[{label:String(row[dimension.value]??index+1),raw:cell(raw,current),number,index}]:[]
 })
})
const visible=computed(()=>points.value.slice(0,12))
const ready=computed(()=>{
 if(!column.value || !points.value.length || !Number.isFinite(max.value-min.value))return false
 if(props.table.rows.some(row=>row[measure.value]!=null && !Number.isFinite(Number(row[measure.value]))))return false
 switch(kind.value){
  case 'metric':return true
  case 'scatter':return !!xColumn.value && scatterPoints.value.length===points.value.length
  case 'funnel':return !!dimensionColumn.value && points.value.every(point=>point.number>=0)
  case 'line':
  case 'area':return dimensionColumn.value?.type==='date' && linePoints.value.every(point=>Number.isFinite(point.x)&&Number.isFinite(point.y))
  default:return !!dimensionColumn.value
 }
})
const min=computed(()=>Math.min(0,...points.value.map(point=>point.number))),max=computed(()=>Math.max(0,...points.value.map(point=>point.number))),total=computed(()=>visible.value.reduce((sum,point)=>sum+point.number,0)),circumference=2*Math.PI*78,palette=['#ff7900','#e7b26b','#c5c0b8','#8aafaf','#b892be','#b2b879','#bd815f','#7f96ae','#c7a091','#7eaa8c','#8d829d','#d1c19e']
const metricValue=computed(()=>{if(props.table.rows.length===1)return props.table.rows[0]![measure.value]??null;if(!column.value?.additive)return null;const values=props.table.rows.map(row=>row[measure.value]);if(values.some(value=>value===null||value===undefined||!/^[-+]?\d+$/.test(value)))return null;try{return values.reduce<bigint>((sum,value)=>sum+BigInt(value!),BigInt(0)).toString()}catch{return null}})
const plot={left:76,right:700,top:22,bottom:214}
const yRange=computed(()=>max.value-min.value || 1)
const scaleY=(value:number)=>plot.bottom-(value-min.value)/yRange.value*(plot.bottom-plot.top)
const axisNumbers=numberFormatter({notation:'compact',maximumSignificantDigits:4})
const ticks=computed(()=>(min.value===max.value?[0]:[0,1,2,3,4].map(step=>max.value-yRange.value*(step/4)))
 .map(value=>({y:scaleY(value),label:axisNumbers.format(value)})))
const linePoints=computed(()=>{
 const sorted=points.value.map(point=>({...point,time:Date.parse(point.label)})).sort((a,b)=>a.time-b.time)
 const first=sorted[0]?.time??0,last=sorted.at(-1)?.time??0
 return sorted.map(point=>({...point,x:first===last?(plot.left+plot.right)/2:plot.left+(point.time-first)/(last-first)*(plot.right-plot.left),y:scaleY(point.number)}))
})
const lineSegments=computed(()=>{
 const segments:typeof linePoints.value[]=[]
 for(const point of linePoints.value){
  const segment=segments.at(-1),previous=segment?.at(-1)
  if(segment && previous && adjacentDateBuckets(previous.label,point.label,props.groupBy??props.table.groupBy))segment.push(point)
  else segments.push([point])
 }
 return segments
})
const segmentPath=(segment:typeof linePoints.value)=>segment.map((point,index)=>`${index?'L':'M'}${point.x.toFixed(2)},${point.y.toFixed(2)}`).join(' ')
const path=computed(()=>lineSegments.value.map(segmentPath).join(' '))
const area=computed(()=>lineSegments.value.map(segment=>`${segmentPath(segment)} L${segment.at(-1)!.x},${scaleY(0)} L${segment[0]!.x},${scaleY(0)} Z`).join(' '))
const barMin=computed(()=>Math.min(0,...visible.value.map(point=>point.number)))
const barMax=computed(()=>Math.max(0,...visible.value.map(point=>point.number)))
const barPercent=(value:number)=>(value-barMin.value)/(barMax.value-barMin.value||1)*100
function barStyle(value:number){
 const size=Math.abs(barPercent(value)-barPercent(0))
 return {inlineSize:`${size}%`,insetInlineStart:`${kind.value==='funnel'?(100-size)/2:barPercent(Math.min(value,0))}%`}
}
function displayLabel(label:string|undefined){return label && dimensionColumn.value?cell(label,dimensionColumn.value):label??''}
function selectKind(value:string){
 if(!kinds.includes(value as Kind))return
 kind.value=value as Kind
 if((value==='line'||value==='area')&&!dateOptions.value.some(option=>option.value===dimension.value))dimension.value=dateOptions.value[0]?.value??''
}
const xColumn=computed(()=>props.table.columns.find(item=>item.id===xMeasure.value&&item.type==='number'&&item.id!==measure.value))
const scatterPoints=computed(()=>{if(!xColumn.value)return [];const raw=props.table.rows.flatMap((row,index)=>{const x=row[xMeasure.value],y=row[measure.value];return x!==null&&x!==undefined&&y!==null&&y!==undefined&&Number.isFinite(Number(x))&&Number.isFinite(Number(y))?[{x:Number(x),y:Number(y),label:(dimension.value?String(row[dimension.value]??index+1):String(index+1))+' · '+x+' / '+y}]:[]}),left=Math.min(0,...raw.map(row=>row.x)),right=Math.max(0,...raw.map(row=>row.x));if(!Number.isFinite(right-left))return [];return raw.map(row=>({...row,x:20+(row.x-left)/(right-left||1)*680,y:225-(row.y-min.value)/(max.value-min.value||1)*205}))})
watch(measure,()=>{if(xMeasure.value===measure.value)xMeasure.value=props.table.columns.find(item=>item.type==='number'&&item.id!==measure.value)?.id??''})
const countryFor=(label:string)=>geography.value?.countries.find(item=>[item.id,item.a3,item.fa,item.en].filter(value=>value&&value!=='-99').some(value=>value.toUpperCase()===label.toUpperCase()))
const mapUnique=computed(()=>new Set(points.value.map(point=>countryFor(point.label)?.a3??point.label.toUpperCase())).size===points.value.length),mapValues=computed(()=>{const values=new Map<string,{number:number;raw:string}>();for(const point of points.value){const country=countryFor(point.label);if(country)values.set(country.a3,{number:point.number,raw:point.raw})}return values}),unmapped=computed(()=>mapValues.value.size<points.value.length)
let disposed=false,controller:AbortController|undefined
async function loadMap(){if(kind.value!=='map'||geography.value||geoLoading.value)return;geoLoading.value=true;controller=new AbortController();try{const data=await $fetch<Geography>('/data/bi-world-110m.json',{signal:controller.signal});if(!disposed)geography.value=data}catch{}finally{if(!disposed)geoLoading.value=false}}
watch(kind,loadMap)
watch(()=>props.table,()=>{
 const initial=props.initial??props.table.visualization
 measure.value=measureOptions.value.some(option=>option.value===initial?.measure)?initial!.measure:measureOptions.value[0]?.value??''
 xMeasure.value=measureOptions.value.find(option=>option.value!==measure.value)?.value??''
 dimension.value=(initial as {dimension?:string}|undefined)?.dimension??dimensionOptions.value[0]?.value??''
 const suggested=props.table.rows.length===1?'metric':dateOptions.value.length?'line':dimensionOptions.value.length?'bar':'table'
 const preferred=initial?.kind??(slots.table && points.value.length?suggested:'table')
 const fallback=availableKinds.value.some(option=>option.value===suggested)?suggested:availableKinds.value[0]?.value??'table'
 selectKind(slots.table && (preferred==='table'||!availableKinds.value.some(option=>option.value===preferred))?fallback:preferred)
 if(!kinds.includes(preferred as Kind)&&!slots.table)kind.value='table'
 view.value=preferred!=='table' && kind.value!=='table' && props.table.rows.length?'chart':'table'
 settingsOpen.value=false
 if(!slots.table || view.value==='chart')void loadMap()
},{immediate:true})
onBeforeUnmount(()=>{disposed=true;controller?.abort()})
</script>
<style scoped>
.bi-chart { min-inline-size:0; margin-block:12px; container-type:inline-size; }
.bi-chart-toolbar { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-block-end:14px; }
.bi-chart-switch { display:flex; gap:2px; padding:2px; background:var(--bg); border:1px solid var(--separator); border-radius:10px; }
.bi-chart-switch button,.bi-chart-settings { display:flex; align-items:center; gap:6px; min-block-size:36px; padding-inline:10px; border-radius:7px; font-size:12px; color:var(--label-2); }
.bi-chart-switch button[aria-pressed=true],.bi-chart-settings[aria-expanded=true] { background:var(--surface-2); color:var(--label); }
.bi-chart-switch button:hover:not(:disabled),.bi-chart-settings:hover { color:var(--tint-text); }
.bi-chart-toolbar button:focus-visible { outline:2px solid var(--tint); outline-offset:2px; }
.bi-chart-toolbar button:disabled { opacity:.5; cursor:not-allowed; }
.bi-chart-controls { grid-template-columns:repeat(auto-fit,minmax(min(100%,132px),1fr)); margin-block-end:16px; }
.bi-metric { font-size:clamp(24px,9cqi,44px)!important; font-weight:600; font-variant-numeric:tabular-nums; color:var(--label); margin-block:18px; overflow-wrap:anywhere; }
.world,.line-chart { inline-size:100%; block-size:auto; max-block-size:380px; }
.chart-grid-line { stroke:var(--separator-soft); vector-effect:non-scaling-stroke; }
.chart-zero-line { stroke:var(--separator); vector-effect:non-scaling-stroke; }
.chart-axis-value { fill:var(--label-2); font-size:15px; font-variant-numeric:tabular-nums; }
.chart-point { fill:var(--tint); stroke:transparent; stroke-width:6px; }
.chart-point:hover { fill:var(--label); stroke:var(--tint); stroke-width:2px; }
.pie { display:block; inline-size:180px; max-inline-size:100%; margin-inline:auto; }
.chart-legend { list-style:none; margin:0; padding:0; display:flex; flex-wrap:wrap; gap:8px 18px; }
.chart-legend li { display:flex; gap:8px; align-items:center; font-size:11px; overflow-wrap:anywhere; }
.chart-legend i { flex:none; inline-size:9px; block-size:9px; border-radius:2px; }
.chart-legend strong,.bar-row strong { font-size:12px; font-weight:400; font-variant-numeric:tabular-nums; }
.horizontal { display:grid; gap:12px; }
.bar-row { display:grid; grid-template-columns:minmax(72px,1fr) minmax(0,2fr) minmax(42px,auto); gap:10px; align-items:center; font-size:12px; }
.bar-row>span { overflow-wrap:anywhere; }
.bar-track { position:relative; block-size:12px; background:var(--surface-2); border-radius:3px; }
.bar-track i { position:absolute; block-size:100%; border-radius:3px; background:var(--tint); }
.bar-track b { position:absolute; inset-block:-2px; inline-size:1px; background:var(--label-2); }
.line-range { display:flex; justify-content:space-between; gap:10px; padding-inline:10.5% 3%; font-size:11px; color:var(--label-2); }
@container (max-width:300px) {
 .bar-row { grid-template-columns:minmax(0,1fr) auto; gap:4px 8px; }
 .bar-track { grid-column:1/-1; grid-row:2; }
 .chart-axis-value { font-size:23px; }
}
@media (pointer:coarse) { .bi-chart-toolbar button { min-block-size:44px; } }
</style>
