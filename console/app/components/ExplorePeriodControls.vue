<template>
 <fieldset class="period-controls" :disabled="disabled">
  <legend>{{ ui.t('زمان و تجمیع') }}</legend>
  <div class="period-fields">
   <label><span>{{ ui.t('بازه زمانی') }}</span><SearchableSelect :model-value="custom?'custom':String(modelValue.days)" :options="periods" :label="ui.t('بازه زمانی')" :searchable="false" :disabled="disabled" @update:model-value="setPeriod" /></label>
   <label><span>{{ ui.t('تجمیع تاریخ') }}</span><SearchableSelect :model-value="modelValue.groupBy??'day'" :options="buckets" :label="ui.t('تجمیع تاریخ')" :searchable="false" :disabled="disabled" @update:model-value="setBucket" /></label>
   <template v-if="custom"><label><span>{{ ui.t('از تاریخ میلادی') }}</span><input type="date" :value="modelValue.from" :max="modelValue.to||undefined" required @input="setDate('from',$event)" /></label><label><span>{{ ui.t('تا تاریخ میلادی') }}</span><input type="date" :value="modelValue.to" :min="modelValue.from||undefined" required @input="setDate('to',$event)" /></label></template>
  </div>
  <p class="hint">{{ ui.t(custom?'هر دو روز ابتدا و انتها در منطقه زمانی تهران شامل می‌شوند؛ حداکثر {0} روز.':marketing?'بازه‌های آماده روزهای تقویمی تهران و امروز را شامل می‌شوند.':'بازه‌های آماده همان پنجرهٔ شناور ۷، ۳۰ یا ۹۰ روز گذشته را نگه می‌دارند.',[ui.numberFormatter().format(maxDays)]) }}</p>
  <p v-if="modelValue.groupBy==='week'||modelValue.groupBy==='month'" class="hint">{{ ui.t('هفته از شنبه و ماه از روز اول ماه میلادی آغاز می‌شود؛ بازه‌های ناقص فقط دادهٔ انتخاب‌شده را دارند. فیلتر تاریخ روی روز اصلی اعمال می‌شود.') }}</p>
 </fieldset>
</template>
<script setup lang="ts">
import {isMarketingExploreDataset} from '../../shared/reports/marketingDatasets'
import type {ExploreQuery} from '../../shared/reports/exploration'
const props=defineProps<{modelValue:ExploreQuery;disabled?:boolean}>(),emit=defineEmits<{'update:modelValue':[ExploreQuery]}>(),ui=useLocale()
const marketing=computed(()=>isMarketingExploreDataset(props.modelValue.dataset)),maxDays=computed(()=>marketing.value?336:366)
const custom=computed(()=>props.modelValue.from!==undefined||props.modelValue.to!==undefined)
const periods=computed(()=>[...[7,30,90].map(value=>({value:String(value),label:ui.t('{0} روز',[ui.numberFormatter().format(value)]),raw:true})),{value:'custom',label:ui.t('بازهٔ دلخواه'),raw:true}])
const buckets=computed(()=>([{value:'day',label:'روزانه'},{value:'week',label:'هفتگی'},{value:'month',label:'ماهانه'}]).map(item=>({...item,label:ui.t(item.label),raw:true})))
function setPeriod(value:string){if(props.disabled)return;const next={...props.modelValue};if(value==='custom'){const day=(at:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(at);next.from=next.from??day(new Date(Date.now()-6*86400000));next.to=next.to??day(new Date())}else if(['7','30','90'].includes(value)){delete next.from;delete next.to;next.days=Number(value) as 7|30|90}else return;emit('update:modelValue',next)}
function setDate(key:'from'|'to',event:Event){if(!props.disabled)emit('update:modelValue',{...props.modelValue,[key]:(event.target as HTMLInputElement).value})}
function setBucket(value:string){if(!props.disabled&&['day','week','month'].includes(value))emit('update:modelValue',{...props.modelValue,groupBy:value as ExploreQuery['groupBy']})}
</script>
<style scoped>
.period-controls{border:0;margin:0;padding:0;min-inline-size:0}.period-controls legend{font-size:12px;color:var(--label-2);margin-block-end:8px}.period-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.period-fields label{display:grid;gap:8px;font-size:12px;color:var(--label-2)}.period-fields input{min-inline-size:0;inline-size:100%;min-block-size:44px}.hint{font-size:12px;color:var(--label-2);line-height:1.8;margin-block:8px 0}@media(max-width:550px){.period-fields{grid-template-columns:1fr}}
</style>

