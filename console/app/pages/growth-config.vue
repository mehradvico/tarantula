<template>
 <div class="behavior-page growth-config-page">
  <header class="intro"><div><h2>{{ ui.t('تنظیمات از راه دور') }}</h2><p class="sub">{{ ui.t('مقادیر و انتشار تدریجی قابلیت‌ها را بدون تغییر نسخهٔ اپ مدیریت کنید.') }}</p></div><SlidersHorizontal :size="23" aria-hidden="true" /></header>
  <p v-if="loading" class="card hint" role="status">{{ ui.t('در حال دریافت تنظیمات…') }}</p>
  <p v-if="error" class="card error" role="alert">{{ ui.t(error) }} <button class="secondary" type="button" :disabled="loading||busy" @click="load">{{ ui.t('تلاش دوباره') }}</button></p>
  <template v-if="state">
   <section class="card publication">
    <div><h3><Radio :size="17" aria-hidden="true" />{{ ui.t(state.published?'نسخهٔ منتشرشدهٔ {0}':'هنوز تنظیماتی منتشر نشده است.',[nf.format(state.published?.version??0)]) }}</h3><p class="hint">{{ ui.t('این مقادیر برای اپ قابل خواندن‌اند؛ از آن‌ها برای تنظیم تجربهٔ کاربر استفاده کنید.') }}</p><p v-if="state.published" class="hint">{{ ui.formatDate(new Date(state.published.publishedAt),{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}) }}</p></div>
    <button class="primary" type="button" :disabled="busy||dirty||state.version===0||!valid" @click="publish"><Send :size="15" aria-hidden="true" />{{ ui.t('انتشار تنظیمات') }}</button>
   </section>
   <section class="card editor" :aria-label="ui.t('پیش‌نویس تنظیمات')">
    <div class="section-head"><h3><Pencil :size="17" aria-hidden="true" />{{ ui.t('پیش‌نویس تنظیمات') }}</h3><button class="secondary" type="button" :disabled="busy||flags.length>=100" @click="add"><Plus :size="15" aria-hidden="true" />{{ ui.t('افزودن پارامتر') }}</button></div>
    <p class="hint">{{ ui.t('ذخیرهٔ پیش‌نویس، اپ را تغییر نمی‌دهد. بعد از ذخیره، انتشار تنظیمات را بزنید.') }}</p>
    <p v-if="!flags.length" class="empty">{{ ui.t('هنوز پارامتری تعریف نشده است.') }}</p>
    <div v-for="flag in flags" :key="flag.id" class="flag-editor">
     <div class="flag-top"><label class="serve"><input v-model="flag.enabled" type="checkbox" role="switch" :disabled="busy" :aria-label="ui.t('ارائه به اپ')" /><span>{{ ui.t('ارائه به اپ') }}</span></label><button class="icon-button delete" type="button" :disabled="busy" :aria-label="ui.t('حذف پارامتر {0}',[flag.key])" @click="flags=flags.filter(row=>row.id!==flag.id)"><Trash2 :size="16" aria-hidden="true" /></button></div>
     <div class="flag-fields"><label><span>{{ ui.t('کلید پارامتر') }}</span><input v-model="flag.key" dir="ltr" type="text" maxlength="64" placeholder="checkout_banner" :aria-label="ui.t('کلید پارامتر')" :disabled="busy" autocomplete="off" spellcheck="false" /></label><label><span>{{ ui.t('نوع مقدار') }}</span><SearchableSelect v-model="flag.type" :options="typeOptions" :label="ui.t('نوع مقدار')" :searchable="false" :disabled="busy" @update:model-value="()=>changeType(flag)" /></label><label><span>{{ ui.t('مقدار پارامتر') }}</span><SearchableSelect v-if="flag.type==='boolean'" v-model="flag.text" :options="booleanOptions" :label="ui.t('مقدار پارامتر')" :searchable="false" :disabled="busy" /><input v-else v-model="flag.text" :inputmode="flag.type==='number'?'decimal':undefined" :maxlength="flag.type==='number'?30:1000" :aria-label="ui.t('مقدار پارامتر')" :disabled="busy" /></label><label><span>{{ ui.t('درصد انتشار') }}</span><input v-model="flag.rollout" inputmode="numeric" maxlength="3" :aria-label="ui.t('درصد انتشار')" :disabled="busy" /></label></div>
     <details class="targeting"><summary>{{ ui.t('شرط‌های نمایش') }}</summary><p class="hint">{{ ui.t('خالی یعنی همه؛ چند مقدار را با ویرگول جدا کنید. همهٔ شرط‌ها باید برقرار باشند.') }}</p><div class="target-fields"><label><span>{{ ui.t('کد کشور') }}</span><input v-model="flag.countries" dir="ltr" placeholder="IR, US" maxlength="50" :aria-label="ui.t('کد کشور')" :disabled="busy" /></label><label><span>{{ ui.t('زبان اپ') }}</span><input v-model="flag.languages" dir="ltr" placeholder="fa, en" maxlength="100" :aria-label="ui.t('زبان اپ')" :disabled="busy" /></label><label><span>{{ ui.t('نسخهٔ اپ') }}</span><input v-model="flag.appVersions" dir="ltr" placeholder="2.0, 2.1" maxlength="650" :aria-label="ui.t('نسخهٔ اپ')" :disabled="busy" /></label></div></details>
    </div>
    <p v-if="!valid" class="error" role="status">{{ ui.t('کلیدهای یکتا، نوع مقدار، شرط‌ها و درصد صفر تا صد را بررسی کنید.') }}</p>
    <div class="actions"><button class="secondary" type="button" :disabled="busy||!valid" @click="save"><Save :size="15" aria-hidden="true" />{{ ui.t(busy?'در حال ذخیره…':'ذخیرهٔ پیش‌نویس') }}</button><p v-if="dirty" class="hint">{{ ui.t('تغییرات ذخیره‌نشده دارید.') }}</p><span v-else class="hint">{{ ui.t('نسخهٔ {0}',[nf.format(state.version)]) }}</span></div>
   </section>
   <section class="card history"><div class="section-head"><h3><History :size="17" aria-hidden="true" />{{ ui.t('تاریخچهٔ انتشار') }}</h3><span class="hint">{{ ui.t('۲۰ نسخهٔ منتشرشدهٔ قبلی نگه داشته می‌شود.') }}</span></div><p v-if="!state.history.length" class="hint">{{ ui.t('هنوز نسخهٔ قبلی برای بازگشت ندارید.') }}</p><ul v-else><li v-for="version in [...state.history].reverse()" :key="version.version"><div><strong>{{ ui.t('نسخهٔ {0}',[nf.format(version.version)]) }}</strong><small>{{ ui.formatDate(new Date(version.publishedAt),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}) }} · {{ ui.t('{0} پارامتر',[nf.format(version.flags.length)]) }}</small></div><button class="secondary" type="button" :disabled="busy" @click="rollback(version.version)"><RotateCcw :size="15" aria-hidden="true" />{{ ui.t('بازگشت به این نسخه') }}</button></li></ul></section>
  </template>
  <p v-if="message" class="hint" role="status">{{ ui.t(message) }}</p>
 </div>
</template>
<script setup lang="ts">
import {History,Pencil,Plus,Radio,RotateCcw,Save,Send,SlidersHorizontal,Trash2} from 'lucide-vue-next'
import {parseGrowthSpec,type GrowthFlag,type GrowthSpec,type PublishedConfig} from '../../shared/growth/config'
import '~/assets/css/behavior.css'
interface State {version:number;draft:GrowthSpec;published:PublishedConfig|null;history:PublishedConfig[];updatedAt:string}
interface EditorFlag {id:string;key:string;type:'string'|'number'|'boolean';text:string;enabled:boolean;rollout:string;salt:string;countries:string;languages:string;appVersions:string}
definePageMeta({path:'/growth/config',title:'تنظیمات از راه دور'})
const confirmDiscard = useDiscardChanges()
const ui=useLocale(),nf=ui.numberFormatter(),state=ref<State|null>(null),flags=ref<EditorFlag[]>([]),loading=ref(true),busy=ref(false),error=ref(''),message=ref('')
const typeOptions=[{value:'boolean',label:'بله / خیر'},{value:'string',label:'متن'},{value:'number',label:'عدد'}],booleanOptions=[{value:'true',label:'بله'},{value:'false',label:'خیر'}]
const digits=(value:string)=>value.replace(/[۰-۹٠-٩]/g,digit=>String(digit.charCodeAt(0)-(digit>='۰'?1776:1632)))
const list=(text:string)=>text.split(/[,،]/).map(item=>item.trim()).filter(Boolean)
const draft=computed(()=>{
 const rows:GrowthFlag[]=[]
 for(const flag of flags.value){
  const number=digits(flag.text),rollout=digits(flag.rollout)
  if((flag.type==='number'&&!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d{1,3})?$/.test(number))||!/^\d{1,3}$/.test(rollout))return null
  rows.push({key:flag.key,value:flag.type==='boolean'?flag.text==='true':flag.type==='number'?Number(number):flag.text,enabled:flag.enabled,rollout:Number(rollout),salt:flag.salt,conditions:{countries:list(flag.countries),languages:list(flag.languages),appVersions:list(flag.appVersions)}})
 }
 return parseGrowthSpec({flags:rows})
})
const valid=computed(()=>!!draft.value),dirty=computed(()=>JSON.stringify(draft.value)!==JSON.stringify(state.value?.draft))
let disposed=false
function fromFlag(flag:GrowthFlag):EditorFlag{return {id:crypto.randomUUID(),key:flag.key,type:typeof flag.value as EditorFlag['type'],text:String(flag.value),enabled:flag.enabled,rollout:String(flag.rollout),salt:flag.salt,countries:flag.conditions.countries.join(', '),languages:flag.conditions.languages.join(', '),appVersions:flag.conditions.appVersions.join(', ')}}
function apply(result:State){state.value=result;flags.value=result.draft.flags.map(fromFlag)}
function add(){if(busy.value||flags.value.length>=100)return;flags.value.push(fromFlag({key:'',value:false,enabled:false,rollout:100,salt:crypto.randomUUID(),conditions:{countries:[],languages:[],appVersions:[]}}));message.value=''}
function changeType(flag:EditorFlag){flag.text=flag.type==='boolean'?'false':flag.type==='number'?'0':''}
async function auth(reason:unknown){if((reason as {statusCode?:number}).statusCode===401)await navigateTo('/login')}
async function load(){if(state.value&&dirty.value&&!(await confirmDiscard()))return;if(disposed)return;loading.value=true;error.value='';try{const result=await $fetch<State>('/api/growth/config');if(!disposed)apply(result)}catch(reason){if(disposed)return;await auth(reason);error.value='دریافت تنظیمات انجام نشد.'}finally{if(!disposed)loading.value=false}}
async function mutate(url:string,method:'PUT'|'POST',body:Record<string,unknown>,success:string){
 if(busy.value||!state.value)return;busy.value=true;error.value='';message.value=''
 try{const result=await $fetch<State>(url,{method,body:{...body,expectedVersion:state.value.version}});if(!disposed){apply(result);message.value=success}}
 catch(reason){if(disposed)return;await auth(reason);const code=(reason as {data?:{statusMessage?:string}}).data?.statusMessage;error.value=code==='growth_version_conflict'?'ادمین دیگری تنظیمات را تغییر داده است. ابتدا دریافت دوباره را بزنید.':'ذخیره یا انتشار تنظیمات انجام نشد.'}
 finally{if(!disposed)busy.value=false}
}
async function save(){if(draft.value)await mutate('/api/growth/config','PUT',{spec:draft.value},'پیش‌نویس ذخیره شد؛ هنوز برای اپ منتشر نشده است.')}
async function publish(){if(!dirty.value&&state.value?.version)await mutate('/api/growth/config/publish','POST',{},'تنظیمات منتشر شد.')}
async function rollback(version:number){await mutate('/api/growth/config/rollback','POST',{publishedVersion:version},'نسخهٔ قبلی با شمارهٔ جدید منتشر شد.')}
onBeforeRouteLeave(async()=>!state.value||!dirty.value||await confirmDiscard('leave'))
onMounted(load);onBeforeUnmount(()=>{disposed=true})
</script>
<style scoped>
.growth-config-page{max-inline-size:1280px;}.publication{display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap;}.publication>div{flex:1;min-inline-size:200px;}.publication .primary{min-block-size:44px;}.flag-editor{padding-block:18px;border-block-start:1px solid var(--separator-soft);margin-block-start:18px;}.flag-top{display:flex;justify-content:space-between;align-items:center;margin-block-end:10px;}.serve{display:flex;align-items:center;gap:9px;font-size:12px;color:var(--label-2);min-block-size:44px;}.serve input{accent-color:var(--tint);inline-size:17px;block-size:17px;}.flag-fields{display:grid;grid-template-columns:1.5fr 1fr 1.5fr .7fr;gap:14px;}.flag-fields label,.target-fields label{display:grid;align-content:start;gap:8px;font-size:12px;color:var(--label-2);}.flag-fields input,.target-fields input{inline-size:100%;min-block-size:44px;}.targeting{margin-block-start:16px;}.targeting summary{display:flex;align-items:center;min-block-size:44px;cursor:pointer;font-size:12px;color:var(--label-2);}.targeting summary:focus-visible{outline:2px solid var(--tint);outline-offset:3px;}.target-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-block-start:10px;}.actions{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding-block-start:16px;border-block-start:1px solid var(--separator-soft);margin-block-start:16px;}.secondary,.primary{min-block-size:44px;}.icon-button{display:grid;place-items:center;inline-size:44px;block-size:44px;border-radius:9px;color:var(--label-2);}.icon-button:hover{background:var(--surface-2);color:var(--tint-text);}.delete:hover{color:var(--bad);}.history ul{list-style:none;padding:0;margin:16px 0 0;}.history li{display:flex;align-items:center;justify-content:space-between;gap:14px;padding-block:12px;border-block-start:1px solid var(--separator-soft);}.history strong{font-size:13px;font-weight:500;}.history small{display:block;color:var(--label-3);font-size:11px;margin-block-start:5px;}@media(max-width:850px){.flag-fields{grid-template-columns:repeat(2,minmax(0,1fr));}}@media(max-width:500px){.flag-fields,.target-fields{grid-template-columns:1fr;}.history li{align-items:start;flex-wrap:wrap;}.publication .primary{inline-size:100%;}}
</style>
