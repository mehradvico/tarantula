<template>
  <main class="campaign-page" dir="rtl">
    <header class="heading"><div><h2>لینک‌های کمپین</h2><p>یک قرارداد نام‌گذاری، لینک آمادهٔ انتشار و تعداد نشست‌های منطبق.</p></div><NuxtLink to="/marketing">گزارش عملکرد مارکتینگ</NuxtLink></header>
    <p v-if="forbidden" role="alert">کتابخانه لینک‌های کمپین فقط برای مالک پروژه در دسترس است.</p>
    <template v-else>
      <form class="builder" @submit.prevent="save">
        <h3>ساخت لینک UTM</h3>
        <p class="hint">نام‌ها با حروف کوچک انگلیسی، عدد، خط تیره یا زیرخط؛ شش رقم پیاپی مجاز نیست و تاریخ در فیلد جدا ثبت می‌شود؛ مالک یعنی نام تیم، بدون نام شخص، شماره یا ایمیل. لینک ذخیره‌شده ثابت می‌ماند.</p>
        <fieldset :disabled="busy || !state"><legend class="sr-only">مشخصات لینک</legend><div class="fields">
          <label class="full">نشانی مقصد<input v-model="form.destination" dir="ltr" type="url" required maxlength="1800" placeholder="https://example.com/products" aria-describedby="destination-help" /></label>
          <p id="destination-help" class="hint full">نشانی عمومی HTTPS؛ فیلترهای category، categoryId، categoryIds، productId، vendorId، brandIds، page، sort، priceFrom و priceTo مجازند. پارامترهای UTM قبلی جایگزین می‌شوند؛ جست‌وجوی آزاد، اطلاعات شخصی، پارامتر ناشناخته و بخش # مجاز نیست.</p>
          <label>منبع · utm_source<input v-model="form.source" dir="ltr" required maxlength="80" pattern="[a-z0-9]+([_-][a-z0-9]+)*" placeholder="instagram" /></label>
          <label>رسانه · utm_medium<input v-model="form.medium" dir="ltr" required maxlength="80" pattern="[a-z0-9]+([_-][a-z0-9]+)*" placeholder="paid-social" /></label>
          <label>نام کمپین · utm_campaign<input v-model="form.campaign" dir="ltr" required maxlength="80" pattern="[a-z0-9]+([_-][a-z0-9]+)*" placeholder="winter-sale" /></label>
          <label>شناسه کمپین · utm_id<input v-model="form.campaignId" dir="ltr" required maxlength="80" pattern="[a-z0-9]+([_-][a-z0-9]+)*" placeholder="winter-2026" /></label>
          <label>محتوا · utm_content<input v-model="form.content" dir="ltr" required maxlength="80" pattern="[a-z0-9]+([_-][a-z0-9]+)*" placeholder="story-a" /></label>
          <label>مالک / تیم<input v-model="form.owner" dir="ltr" required maxlength="80" pattern="[a-z0-9]+([_-][a-z0-9]+)*" placeholder="growth" /></label>
          <label>تاریخ کمپین (میلادی)<input v-model="form.campaignDate" type="date" min="0001-01-02" max="9999-12-30" required /></label>
        </div></fieldset>
        <div class="preview"><h4>پیش‌نمایش قرارداد نام‌گذاری</h4><code dir="ltr">{{ naming || 'date_owner_campaign_source_medium_content' }}</code><button type="button" :disabled="!preview || busy" @click="copy(naming)">کپی نام</button><h4>لینک نهایی</h4><textarea :value="preview" dir="ltr" readonly rows="3" aria-label="پیش‌نمایش لینک نهایی" placeholder="با تکمیل فرم، لینک نهایی اینجا نمایش داده می‌شود." /><div class="actions"><button type="button" :disabled="!preview || busy" @click="copy(preview)">کپی لینک</button><button class="primary" type="submit" :disabled="busy || !state || !preview">{{ busy ? 'در حال ذخیره…' : 'ذخیره در کتابخانه' }}</button></div></div>
        <p v-if="message" role="status">{{ message }}</p>
        <label v-if="manualCopy">کپی خودکار در دسترس نیست؛ متن را انتخاب و کپی کنید<textarea :value="manualCopy" dir="ltr" readonly rows="3" @focus="selectText" /></label>
      </form>
      <section class="library" aria-labelledby="library-title">
        <div class="heading"><div><h3 id="library-title">کتابخانه پروژه</h3><p class="hint">{{ nf.format(state?.links.length ?? 0) }} از ۲۰۰ لینک؛ مقصد، مالک و تاریخ در پارامترهای UTM ارسال نمی‌شوند.</p></div><button type="button" :disabled="loading || busy" @click="load">{{ loading ? 'در حال دریافت…' : 'تازه‌سازی کتابخانه' }}</button></div>
        <p v-if="libraryError" role="alert">{{ libraryError }}</p>
        <form class="period" @submit.prevent="loadSessions"><label>نشست‌ها از تاریخ<input v-model="from" type="date" min="0001-01-02" max="9999-12-30" required /></label><label>تا تاریخ<input v-model="to" type="date" min="0001-01-02" max="9999-12-30" required /></label><button type="submit" :disabled="sessionsLoading || !state">{{ sessionsLoading ? 'در حال دریافت…' : 'دریافت نشست‌ها' }}</button></form>
        <p class="hint">بازه پیش‌فرض ۳۰ روز، روزهای تهران؛ تطبیق دقیق هر پنج پارامتر UTM با اولین رویداد $campaign در همان نشستِ دارای شروع ثبت‌شده. این عدد نشست است، نه کلیک؛ ورود با UTM دیگر در همان نشست، بازدید یا نشست تازه نمی‌سازد. شناسه کمپین می‌تواند مشترک باشد؛ برای تفکیک لینک، محتوا را متفاوت بگذارید. ترکیب تکراری ذخیره نمی‌شود. نشست‌های بدون رضایت یا ردیابی جدید در شمارش نیستند.</p>
        <p v-if="sessionsError" role="status">{{ sessionsError }} <button type="button" :disabled="sessionsLoading" @click="loadSessions">تلاش دوباره</button></p>
        <p v-if="sessions?.truncated" role="status">پوشش گزارش ناقص است؛ تعداد نشست‌ها نامشخص است.</p>
        <p v-if="sessions" class="hint">دادهٔ {{ sessions.from }} تا {{ sessions.to }} · دریافت: {{ formatTime(sessions.generatedAt) }}</p>
        <p v-if="loading && !state" role="status">در حال دریافت لینک‌های ذخیره‌شده…</p>
        <p v-else-if="state && !state.links.length">هنوز لینکی ذخیره نشده است. فرم بالا را تکمیل کنید و «ذخیره در کتابخانه» را بزنید.</p>
        <div v-else-if="state?.links.length" class="table-wrap" tabindex="0" role="region" aria-label="کتابخانه لینک‌های کمپین"><table><caption class="sr-only">لینک‌ها و نشست‌های واقعی در بازه انتخاب‌شده</caption><thead><tr><th scope="col">کمپین و نام قرارداد</th><th scope="col">منبع / رسانه / محتوا</th><th scope="col">شناسه کمپین</th><th scope="col">نشست منطبق</th><th scope="col">عملیات</th></tr></thead><tbody><tr v-for="row in state.links" :key="row.id"><th scope="row"><strong>{{ row.campaign }}</strong><code dir="ltr">{{ campaignLinkName(row) }}</code><small>{{ row.owner }} · {{ row.campaignDate }}</small><details><summary>مشاهده لینک</summary><textarea :value="campaignLinkUrl(row)" dir="ltr" readonly rows="3" :aria-label="`لینک ${row.campaign}`" /></details></th><td><span dir="ltr">{{ row.source }} / {{ row.medium }} / {{ row.content }}</span></td><td dir="ltr">{{ row.campaignId }}</td><td class="count">{{ count(row.id) }}</td><td><div class="row-actions"><button type="button" :disabled="busy" @click="copy(campaignLinkUrl(row))">کپی لینک</button><button type="button" :disabled="busy" @click="copy(campaignLinkName(row))">کپی نام</button><button type="button" :disabled="busy" @click="removing = row.id">حذف</button></div><div v-if="removing === row.id" class="confirm"><p>این لینک از کتابخانه حذف شود؟ لینک منتشرشده فعال می‌ماند.</p><button type="button" :disabled="busy" @click="remove(row.id)">تأیید حذف</button><button type="button" :disabled="busy" @click="removing = ''">انصراف</button></div></td></tr></tbody></table></div>
      </section>
    </template>
  </main>
</template>

<script setup lang="ts">
import { campaignLinkName, campaignLinkUrl, parseCampaignLink, type CampaignLinkInput, type CampaignLinkState, type CampaignLinkSessions } from '~~/shared/marketing/campaignLinks'
definePageMeta({ title: 'لینک‌های کمپین', path: '/marketing/campaigns' })
const nf = new Intl.NumberFormat('fa-IR'), formatter = new Intl.DateTimeFormat('en-CA',{ timeZone: 'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit' })
function day(date: Date) { const parts = formatter.formatToParts(date); return ['year','month','day'].map(key => parts.find(row => row.type === key)!.value).join('-') }
const today = day(new Date()), from = ref(new Date(Date.parse(today)-29*86400000).toISOString().slice(0,10)), to = ref(today)
const form = reactive<CampaignLinkInput>({ destination:'',source:'',medium:'',campaign:'',campaignId:'',content:'',owner:'',campaignDate:today })
const state = ref<CampaignLinkState | null>(null), sessions = ref<CampaignLinkSessions | null>(null), forbidden = ref(false), loading = ref(false), busy = ref(false), sessionsLoading = ref(false), message = ref(''), libraryError = ref(''), sessionsError = ref(''), removing = ref(''), manualCopy = ref('')
const preview = computed(() => { try { return campaignLinkUrl(form) } catch { return '' } }), naming = computed(() => { try { return campaignLinkName(parseCampaignLink(form)) } catch { return '' } })
let disposed = false, libraryRequest = 0, sessionsRequest = 0, libraryController: AbortController | null = null, sessionsController: AbortController | null = null, mutationController: AbortController | null = null
function status(error: unknown) { const e = error as {statusCode?:number;response?:{status?:number}}; return e?.statusCode ?? e?.response?.status }
function errorCode(error: unknown) { return (error as {data?:{statusMessage?:string}})?.data?.statusMessage }
function revoke() { forbidden.value = true; state.value = null; sessions.value = null; manualCopy.value = ''; message.value = ''; sessionsError.value = ''; libraryError.value = ''; libraryController?.abort(); sessionsController?.abort(); mutationController?.abort() }
function count(id: string) { const value = sessions.value?.links.find(row => row.id === id)?.sessions; return value == null ? 'نامشخص' : nf.format(value) }
function formatTime(value: string) { return new Intl.DateTimeFormat('fa-IR',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Tehran'}).format(new Date(value)) }
function selectText(event: FocusEvent) { (event.target as HTMLTextAreaElement).select() }
async function copy(text: string) { if (!text) return; manualCopy.value = ''; try { await navigator.clipboard.writeText(text); if (!disposed) message.value = 'کپی شد.' } catch { if (!disposed) { manualCopy.value = text; message.value = 'کپی خودکار انجام نشد؛ متن آمادهٔ کپی دستی است.' } } }
function clearSessions() { sessionsRequest++; sessionsController?.abort(); sessions.value = null; sessionsError.value = ''; sessionsLoading.value = false }
watch([from,to],clearSessions)
async function load() {
  const id = ++libraryRequest; libraryController?.abort(); libraryController = new AbortController(); loading.value = true; libraryError.value = ''
  try { const result = await $fetch<CampaignLinkState>('/api/marketing/campaigns',{signal:libraryController.signal}); if (disposed || id !== libraryRequest) return; state.value = result; await loadSessions() }
  catch (error) { if (disposed || id !== libraryRequest) return; if (status(error) === 403) revoke(); else { state.value = null; clearSessions(); libraryError.value = 'کتابخانه دریافت نشد. دوباره تازه‌سازی کنید.' } }
  finally { if (!disposed && id === libraryRequest) loading.value = false }
}
async function loadSessions() {
  if (!state.value || forbidden.value) return
  clearSessions(); const id = ++sessionsRequest, start = from.value, end = to.value
  if (!/^\d{4}-\d\d-\d\d$/.test(start) || !/^\d{4}-\d\d-\d\d$/.test(end) || end < start || Date.parse(end)-Date.parse(start)>335*86400000) { sessionsError.value = 'بازه معتبر تا ۳۳۶ روز انتخاب کنید.'; return }
  sessionsController = new AbortController(); sessionsLoading.value = true
  try { const result = await $fetch<CampaignLinkSessions>('/api/marketing/campaigns/sessions',{query:{from:start,to:end},signal:sessionsController.signal}); if (!disposed && id === sessionsRequest) sessions.value = result }
  catch (error) { if (disposed || id !== sessionsRequest) return; if (status(error) === 403) revoke(); else sessionsError.value = 'داده نشست‌ها دریافت نشد؛ تعداد نامشخص است.' }
  finally { if (!disposed && id === sessionsRequest) sessionsLoading.value = false }
}
async function mutate(body: Record<string,unknown>) {
  if (!state.value || busy.value || forbidden.value) return
  busy.value = true; message.value = ''; manualCopy.value = ''; mutationController = new AbortController()
  try { const result = await $fetch<CampaignLinkState>('/api/marketing/campaigns',{method:'PATCH',body:{expectedVersion:state.value.version,...body},signal:mutationController.signal}); if (disposed) return; state.value = result; removing.value = ''; message.value = body.action === 'remove' ? 'لینک از کتابخانه حذف شد.' : 'لینک در کتابخانه پروژه ذخیره شد.'; await loadSessions() }
  catch (error) { if (disposed) return; if (status(error) === 403) revoke(); else if (status(error) === 409) { await load(); message.value = errorCode(error) === 'campaign_duplicate' ? 'این ترکیب UTM قبلاً ثبت شده است؛ برای تفکیک، محتوا را تغییر دهید.' : errorCode(error) === 'campaign_library_limit' ? 'سقف ۲۰۰ لینک پر شده است.' : 'کتابخانه هم‌زمان تغییر کرده است؛ نسخه تازه دریافت شد. فرم را بررسی و دوباره ذخیره کنید.' } else message.value = 'ذخیره انجام نشد؛ نشانی عمومی و پارامترهای فرم را بررسی و دوباره تلاش کنید.' }
  finally { if (!disposed) busy.value = false }
}
function save() { try { void mutate({action:'create',input:parseCampaignLink(form)}) } catch { message.value = 'نشانی مقصد و همه نام‌ها را طبق راهنمای فرم تکمیل کنید.' } }
function remove(id: string) { void mutate({action:'remove',id}) }
onMounted(load)
onBeforeUnmount(() => { disposed = true; libraryRequest++; sessionsRequest++; libraryController?.abort(); sessionsController?.abort(); mutationController?.abort() })
</script>

<style scoped>
.campaign-page{display:grid;gap:24px;color:var(--label);font-family:var(--font-ui);padding:24px;min-inline-size:0}.campaign-page *{box-sizing:border-box}.heading{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}h2{font-size:var(--t-large-title);margin:0 0 8px}h3{font-size:var(--t-title-3);margin:0 0 12px}h4{font-size:var(--t-subhead);margin:16px 0 8px}p{line-height:1.9;margin:8px 0}.hint{font-size:var(--t-footnote);color:var(--label-2);max-inline-size:90ch}a{color:var(--tint-text);text-underline-offset:4px;min-block-size:44px;align-content:center}.builder,.library{padding:24px;border:1px solid var(--separator);border-radius:14px;background:var(--surface-1);min-inline-size:0}fieldset{padding:0;margin:20px 0;border:0;min-inline-size:0}.fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.full{grid-column:1/-1}label{display:grid;gap:8px;font-size:var(--t-subhead)}input,textarea,button{font:inherit;min-block-size:44px;min-inline-size:0;color:var(--label);background:var(--surface-2);border:1px solid var(--separator);border-radius:10px;padding:10px 12px}textarea{inline-size:100%;resize:vertical;overflow-wrap:anywhere;line-height:1.8}input,textarea{caret-color:var(--tint-text)}button{cursor:pointer;font-size:var(--t-subhead);font-weight:600}button:hover:not(:disabled){border-color:var(--tint)}button:disabled,fieldset:disabled{opacity:.55;cursor:default}.primary{background:var(--tint);border-color:var(--tint);color:var(--on-tint)}:is(button,input,textarea,a,summary,.table-wrap):focus-visible{outline:2px solid var(--tint-text);outline-offset:3px}.preview{border-block-start:1px solid var(--separator);padding-block-start:4px}.preview>code{display:block;margin-block-end:12px;overflow-wrap:anywhere;color:var(--label-2)}.actions,.period,.row-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.actions{margin-block-start:12px}.period{margin-block:20px;align-items:end}.table-wrap{overflow:auto;max-inline-size:100%;scrollbar-color:var(--separator) var(--surface-1)}table{border-collapse:collapse;inline-size:100%;min-inline-size:760px;font-size:var(--t-subhead)}th,td{text-align:start;border-block-end:1px solid var(--separator);padding:16px 12px;vertical-align:top}thead th{color:var(--label-2);font-weight:500}tbody th{font-weight:400;max-inline-size:340px}tbody th strong,tbody th code,tbody th small{display:block;margin-block-end:7px}code{font-size:var(--t-footnote);overflow-wrap:anywhere}small{color:var(--label-2)}.count{font-variant-numeric:tabular-nums;white-space:nowrap}summary{cursor:pointer;color:var(--tint-text);min-block-size:44px;align-content:center}.confirm{padding-block-start:12px;max-inline-size:260px}.confirm p{font-size:var(--t-footnote)}.sr-only{position:absolute;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%)}::selection{background:var(--tint);color:var(--on-tint)}@media(max-width:1000px){.fields{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){.campaign-page{padding:16px 10px}.builder,.library{padding:16px}.fields{grid-template-columns:1fr}.actions>*{flex:1}.period label{flex:1}.period button{flex-basis:100%}h2{font-size:21px}}
</style>

