<template>
  <div class="behavior-page">
    <header class="intro"><div><h2>{{ $t("گروه‌های رفتاری") }}</h2><p class="sub">{{ $t("تعداد بازدیدکنندگان با رفتار مشترک را بسنجید و تعریف گروه را برای ادمین‌ها ذخیره کنید.") }}</p></div><AnalyticsPeriod v-model="days" /></header>
    <form class="card" @submit.prevent="run">
      <div class="section-head"><h3><UsersRound :size="17" aria-hidden="true" />{{ $t("شرط عضویت در گروه") }}</h3><SearchableSelect v-model="match" :options="matchOptions" :label="$t(&quot;تطبیق رویدادها&quot;)" :searchable="false" /></div>
      <div class="conditions"><div v-for="(condition, index) in conditions" :key="condition.id" class="condition"><span class="index tabular">{{ $t(nf.format(index + 1)) }}</span><SearchableSelect v-model="condition.name" :options="options" :label="$t(`رویداد شرط ${nf.format(index + 1)}`)" /><button type="button" class="icon-button" :disabled="conditions.length <= 1" :aria-label="$t(`حذف شرط ${nf.format(index + 1)}`)" @click="conditions.splice(index, 1)"><X :size="15" aria-hidden="true" /></button></div></div>
      <div class="actions"><button class="secondary" type="button" :disabled="conditions.length >= 6" @click="conditions.push({ id: ++sequence, name: 'add_to_cart' })"><Plus :size="14" aria-hidden="true" />{{ $t("افزودن شرط") }}</button><label class="minimum">{{ $t("حداقل وقوع هر رویداد") }}<input v-model.number="minimum" type="number" required min="1" max="100" /><span>{{ $t("بار در بازه") }}</span></label><button type="submit" class="primary" :disabled="loading || !valid"><Calculator :size="15" aria-hidden="true" />{{ $t("محاسبهٔ جمعیت") }}</button></div>
      <p class="hint">{{ $t("شرط‌ها در کل بازه و میان همهٔ نشست‌های همان بازدیدکننده بررسی می‌شوند؛ ترتیب وقوع مهم نیست. برای ترتیب و ریزش از گزارش قیف استفاده کنید.") }}</p>
    </form>
    <p v-if="loading" class="status" role="status">{{ $t("در حال محاسبهٔ جمعیت…") }}</p><p v-if="error" class="card error" role="alert">{{ $t(error) }}</p>
    <div v-if="report" class="kpis"><article class="card kpi"><span>{{ $t("اعضای گروه") }}</span><strong class="tabular">{{ $t(nf.format(report.visitors)) }}</strong></article><article class="card kpi"><span>{{ $t("همهٔ بازدیدکنندگان فعال بازه") }}</span><strong class="tabular">{{ $t(nf.format(report.allVisitors)) }}</strong></article><article class="card kpi"><span>{{ $t("سهم گروه از بازدیدکنندگان") }}</span><strong class="tabular">{{ $t(report.allVisitors ? pf.format(report.visitors / report.allVisitors) : '—') }}</strong></article></div>
    <section class="card"><div class="section-head"><h3><Bookmark :size="17" aria-hidden="true" />{{ $t("تعریف‌های ذخیره‌شده") }}</h3><button class="secondary" type="button" :disabled="definitionsLoading" @click="loadDefinitions"><RefreshCw :size="14" aria-hidden="true" />{{ $t("دریافت دوباره") }}</button></div>
      <form class="save-form" @submit.prevent="save"><label><span class="sr-only">{{ $t("نام گروه") }}</span><input v-model="name" required maxlength="60" :placeholder="$t(&quot;نام گروه؛ مثلاً علاقه‌مندان خرید&quot;)" /></label><button type="submit" class="primary" :disabled="saving || !name.trim() || !valid"><BookmarkPlus :size="15" aria-hidden="true" />{{ $t(saving ? 'در حال ذخیره…' : 'ذخیرهٔ شرایط فعلی') }}</button></form>
      <p v-if="definitionError" class="error" role="alert">{{ $t(definitionError) }}</p><p v-if="message" class="status" role="status">{{ $t(message) }}</p>
      <p v-if="definitionsLoading" class="empty">{{ $t("در حال دریافت گروه‌ها…") }}</p><p v-else-if="!definitions.length && !definitionError" class="empty">{{ $t("هنوز گروهی ذخیره نشده است.") }}</p>
      <div v-else class="definitions"><article v-for="item in definitions" :key="item.id" class="definition"><div><h4>{{ item.name }}</h4><p>{{ $t(nf.format(item.days)) }} {{ $t("روز ·") }} {{ $t(item.match === 'all' ? 'همهٔ رویدادها' : 'دست‌کم یکی از رویدادها') }} {{ $t("· حداقل") }} {{ $t(nf.format(item.minimum)) }} {{ $t("بار") }}</p><div class="tags"><span v-for="event in item.events" :key="event" :title="event">{{ eventName(event) }}</span></div></div><div class="definition-actions"><button type="button" class="secondary" @click="apply(item)">{{ $t("نمایش جمعیت") }}</button><button type="button" class="icon-button" :disabled="removing === item.id" :aria-label="$t(`حذف تعریف ${item.name}`)" @click="remove(item)"><Trash2 :size="15" aria-hidden="true" /></button></div></article></div>
      <p class="hint">{{ $t("تعریف گروه ذخیره می‌شود، شمار اعضا با دادهٔ فعلی دوباره محاسبه خواهد شد. شناسه یا مشخصات اعضا نمایش داده نمی‌شود. حذف تعریف، رویدادها یا حساب‌های پاستیل را حذف نمی‌کند.") }}</p>
    </section>
  </div>
</template>
<script setup lang="ts">
import { Bookmark, BookmarkPlus, Calculator, Plus, RefreshCw, Trash2, UsersRound, X } from 'lucide-vue-next'
import '~/assets/css/behavior.css'
const localeUi = useLocale()
const { eventName } = useEventDisplay()

interface Audience { match: string; minimum: number; visitors: number; allVisitors: number }
interface Definition { id: string; name: string; events: string[]; days: number; match: string; minimum: number }
definePageMeta({ title: 'گروه‌های رفتاری' })
const days = ref(7), match = ref('all'), minimum = ref(1)
let sequence = 1
const conditions = ref([{ id: 1, name: 'view_item' }])
const matchOptions = [{ value: 'all', label: 'همهٔ رویدادها' }, { value: 'any', label: 'دست‌کم یکی از رویدادها' }]
const nf = localeUi.numberFormatter(), pf = localeUi.numberFormatter({ style: 'percent', maximumFractionDigits: 1 })
const { options } = useEventOptions(days), { report, loading, error, load, clear } = useBehaviorReport<Audience>('audience')
const definitions = ref<Definition[]>([]), definitionsLoading = ref(false), definitionError = ref(''), message = ref(''), name = ref(''), saving = ref(false), removing = ref('')
const valid = computed(() => conditions.value.every(row => row.name) && Number.isInteger(minimum.value) && minimum.value >= 1 && minimum.value <= 100)
const input = () => ({ days: days.value, events: [...new Set(conditions.value.map(row => row.name))], match: match.value, minimum: minimum.value })
function run() { if (valid.value) void load(input()) }
async function authError(error: unknown) { if ((error as { statusCode?: number }).statusCode === 401) await navigateTo('/login') }
async function loadDefinitions() {
  definitionsLoading.value = true; definitionError.value = ''
  try { definitions.value = await $fetch<Definition[]>('/api/audiences') }
  catch (error) { await authError(error); definitionError.value = 'تعریف‌های ذخیره‌شده در دسترس نیستند.' }
  finally { definitionsLoading.value = false }
}
async function save() {
  if (saving.value || !valid.value || !name.value.trim()) return
  saving.value = true; definitionError.value = ''; message.value = ''
  try { const item = await $fetch<Definition>('/api/audiences', { method: 'POST', body: { ...input(), name: name.value.trim() } }); definitions.value.push(item); name.value = ''; message.value = 'تعریف گروه ذخیره شد.' }
  catch (error) { await authError(error); definitionError.value = (error as { statusCode?: number }).statusCode === 409 ? 'نام گروه تکراری است یا سقف گروه‌های پروژه پر شده است.' : 'ذخیرهٔ گروه انجام نشد.' }
  finally { saving.value = false }
}
async function remove(item: Definition) {
  if (!window.confirm(localeUi.t('تعریف گروه «{0}» حذف شود؟', [item.name]))) return
  removing.value = item.id; definitionError.value = ''; message.value = ''
  try { await $fetch(`/api/audiences/${item.id}`, { method: 'DELETE' }); definitions.value = definitions.value.filter(row => row.id !== item.id); message.value = 'تعریف گروه حذف شد.' }
  catch (error) { await authError(error); definitionError.value = 'حذف تعریف انجام نشد.' }
  finally { removing.value = '' }
}
let applying = false
async function apply(item: Definition) {
  applying = true; days.value = item.days; match.value = item.match; minimum.value = item.minimum; conditions.value = item.events.map(name => ({ id: ++sequence, name }))
  await nextTick(); applying = false; run()
}
watch([conditions, match, minimum], clear, { deep: true }); watch(days, () => { if (!applying) run() })
onMounted(() => { void loadDefinitions(); run() })
</script>
<style scoped>
.conditions { display: grid; gap: 12px; margin-block: 18px; }.condition { display: flex; align-items: center; gap: 9px; }.condition .searchable-select { flex: 1; min-width: 0; }.index { width: 27px; font-size: 12px; color: var(--tint-text); }
.icon-button { width: 34px; height: 36px; flex-shrink: 0; display: grid; place-items: center; border: 1px solid var(--separator-soft); border-radius: 9px; background: transparent; color: var(--label-3); }.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }.minimum { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--label-2); margin-inline-start: auto; }.minimum input { width: 70px; }
.save-form { display: flex; gap: 10px; margin-block: 18px; }.save-form label { flex: 1; min-width: 0; }.save-form input { width: 100%; }.definitions { display: grid; }.definition { display: flex; align-items: center; justify-content: space-between; gap: 16px; border-top: 1px solid var(--separator-soft); padding-block: 17px; }.definition h4 { font-size: 13px; font-weight: 500; }.definition p { font-size: 11px; color: var(--label-3); margin-top: 6px; }.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }.tags span { font-size: 10px; padding: 4px 8px; border-radius: 7px; color: var(--label-2); background: var(--surface-2); }.definition-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.sr-only { position: absolute; width: 1px; height: 1px; clip: rect(0,0,0,0); overflow: hidden; }
@media (max-width: 650px) { .definition { align-items: start; flex-direction: column; }.minimum { margin-inline-start: 0; flex-wrap: wrap; }.save-form { flex-wrap: wrap; }.save-form label { min-width: 100%; } }
</style>
