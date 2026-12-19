<template>
 <section class="bi-stack" :aria-label="result.title">
  <div class="bi-view-toolbar">
   <p class="bi-hint">{{ c('updated') }} · {{ formatDate(new Date(result.generatedAt), { dateStyle:'short', timeStyle:'short' }) }} · {{ c('version') }} {{ nf.format(result.version) }}</p>
   <details class="bi-export">
    <summary class="secondary"><Download :size="16" aria-hidden="true"/>{{ language==='fa'?'خروجی':'Export' }}</summary>
    <div class="bi-export-menu">
     <button v-for="format in formats" :key="format" type="button" class="secondary"
      :disabled="busy || exporting || format==='pdf' && (!services.pdf || language==='fa' && !services.pdfPersianFont)"
      @click="download(format, { kind:result.kind, id:result.id, ...options })">
      {{ format==='pdf'?c('serverPdf'):format==='print'?(language==='fa'?'چاپ / PDF مرورگر':'Print / Browser PDF'):c(format==='csv'?'exportCsv':'exportXlsx') }}
     </button>
    </div>
   </details>
  </div>
  <p v-if="exportError" role="alert" class="error">{{ exportError }}</p>
  <p v-if="!result.tables.length" class="bi-empty" role="status">{{ c('noRows') }}</p>
  <div v-else class="bi-view-grid" :style="gridColumns">
   <article v-for="item in result.tables" :key="item.id" class="bi-view-card">
    <h3 v-if="item.title!==result.title || result.tables.length>1" dir="auto">{{ item.title }}</h3>
    <BiChart :table="item.table">
     <template #table>
      <div v-if="query && result.kind==='explore' && dimensions.length" class="bi-view-drill">
       <label class="bi-label">{{ c('drillNext') }}<SearchableSelect v-model="next" :options="dimensions" :label="c('drillNext')"/></label>
       <p v-if="query.filters.some(filter=>query.measures.includes(filter.field))" class="bi-hint">{{ c('drillUnsupported') }}</p>
      </div>
      <BiResultTable :table="item.table" :drill="canDrill" @drill="drill"/>
     </template>
    </BiChart>
   </article>
  </div>
  <p v-if="drilling" class="bi-hint" role="status">{{ c('loading') }}</p>
  <p v-if="failure" class="error" role="alert">{{ failure }}</p>
  <article v-if="detail" class="card bi-stack">
   <div class="section-head"><h3>{{ c('drill') }}</h3><button class="secondary" type="button" @click="detail=null">{{ c('close') }}</button></div>
   <p class="bi-code">{{ detailGroup }}</p>
   <BiResultTable :table="detail"/>
  </article>
 </section>
</template>
<script setup lang="ts">
import {Download} from 'lucide-vue-next'
import type {BiRunResult} from '../../server/utils/biExecution'
import type {BiTable} from '../../shared/bi/types'
import type {ExploreQuery,ExploreTable} from '../../shared/reports/exploration'
const props=defineProps<{result:BiRunResult;busy?:boolean;options?:Record<string,unknown>;query?:ExploreQuery;columns?:1|2|3}>()
const {c,nf,formatDate,error,t,language}=useBiCopy(),{download,exporting,exportError}=useBiExport(),next=ref(''),detail=shallowRef<BiTable|null>(null),detailGroup=ref(''),drilling=ref(false),failure=ref('')
const formats = ['csv', 'xlsx', 'print', 'pdf'] as const
const gridColumns = computed(() => {
 const count = Math.min(props.result.tables.length || 1, props.columns ?? 2)
 return {'--bi-view-columns':count, '--bi-view-medium-columns':Math.min(count, 2)}
})
const services=ref({pdf:false,pdfPersianFont:false});let servicesController:AbortController|undefined
onMounted(async()=>{servicesController=new AbortController();try{const value=await $fetch<typeof services.value>('/api/bi/services',{signal:servicesController.signal});if(!disposed)services.value=value}catch{}})
const fields:Record<string,string[]>={events:['day','event','page','referrer','country'],product_sales:['day','product'],service_bookings:['day','kind','vendor','service','package']},labels:Record<string,string>={day:'روز',event:'رویداد',page:'صفحه',referrer:'ارجاع‌دهنده',country:'کشور',product:'کالا',kind:'نوع',vendor:'نمایندگی',service:'خدمت',package:'بسته'},dimensions=computed(()=>(fields[props.query?.dataset??'']??[]).filter(field=>!props.query?.dimensions.includes(field)).map(value=>({value,label:t(labels[value]??value),raw:true}))),canDrill=computed(()=>!!props.query&&!!next.value&&!props.query.filters.some(filter=>props.query!.measures.includes(filter.field))&&!drilling.value)
let controller:AbortController|undefined,epoch=0,disposed=false
async function drill(row:Record<string,string|null>){if(!canDrill.value)return;controller?.abort();controller=new AbortController();const id=++epoch;drilling.value=true;failure.value='';detail.value=null;detailGroup.value=props.query!.dimensions.map(field=>String(row[field]??'')).join(' · ');try{const table=await $fetch<ExploreTable>('/api/bi/run',{method:'POST',body:{operation:'drill',kind:props.result.kind,id:props.result.id,query:props.query,row,next:next.value},signal:controller.signal});if(id===epoch&&!disposed)detail.value={columns:table.columns,rows:table.rows.map(item=>Object.fromEntries(table.columns.map(column=>[column.id,item[column.id]===null?null:String(item[column.id]??'')]))),truncated:table.truncated,generatedAt:table.generatedAt}}catch(reason){if(id===epoch&&!disposed)failure.value=error(reason)}finally{if(id===epoch)drilling.value=false}}
watch(()=>props.result,()=>{epoch++;controller?.abort();drilling.value=false;detail.value=null;next.value=dimensions.value[0]?.value??''},{immediate:true});watch(next,()=>{epoch++;controller?.abort();drilling.value=false;detail.value=null});onBeforeUnmount(()=>{disposed=true;epoch++;controller?.abort();servicesController?.abort()})
</script>
