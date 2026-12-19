<template>
  <div class="page">
    <header class="intro">
      <div><h2>{{ $t("بازدید و لینک نمایندگی") }}</h2><p>{{ $t("رفتار بازدیدکنندگان نمایندگی‌های فعال و احرازهویت‌شده") }}</p></div>
      <div class="period" :aria-label="$t(&quot;بازه زمانی&quot;)">
        <button v-for="n in [7, 30]" :key="n" type="button" :class="{ active: days === n }" :aria-pressed="days === n" @click="days = n">{{ $t('{0} روز', [nf.format(n)]) }}</button>
      </div>
    </header>

    <section class="card selection" :aria-label="$t(&quot;انتخاب نمایندگی&quot;)">
      <div class="selection-icon"><Store :size="21" :stroke-width="1.6" aria-hidden="true" /></div>
      <label><span>{{ $t("نوع نمایندگی") }}</span><SearchableSelect v-model="kind" :options="kinds" :label="$t(&quot;نوع نمایندگی&quot;)" :searchable="false" /></label>
      <label class="vendor-picker"><span>{{ $t("نام نمایندگی") }}</span><SearchableSelect v-model="vendorId" :options="vendorOptions" :label="$t(&quot;نام نمایندگی&quot;)" :search-placeholder="$t(&quot;جست‌وجوی نام یا شهر…&quot;)" :disabled="vendorsLoading" /></label>
      <button class="refresh" type="button" :disabled="loading || vendorsLoading" :aria-label="$t(&quot;دریافت دوباره گزارش&quot;)" @click="refresh"><RefreshCw :size="16" aria-hidden="true" /></button>
      <p v-if="vendorsError" class="error wide" role="alert">{{ $t(vendorsError) }}</p>
    </section>

    <div v-if="!vendorId" class="card empty"><MousePointer2 :size="25" aria-hidden="true" /><p>{{ $t("یک نمایندگی انتخاب کنید تا بازدید صفحه و ورودی لینک‌هایش را ببینید.") }}</p></div>
    <template v-else>
      <div v-if="loading" class="notice" role="status">{{ $t("در حال دریافت گزارش…") }}</div>
      <div v-if="reportError" class="card error" role="alert">{{ $t(reportError) }}</div>
      <template v-if="report">
        <section class="kpis" :aria-label="$t(&quot;آمار صفحه&quot;)">
          <article v-for="metric in metrics" :key="metric.label" class="card kpi">
            <component :is="metric.icon" :size="17" :stroke-width="1.6" aria-hidden="true" />
            <span>{{ $t(metric.label) }}</span><strong class="tabular">{{ $t(nf.format(metric.value)) }}</strong>
          </article>
        </section>
        <section class="card">
          <div class="section-head"><div><h3><ChartNoAxesColumnIncreasing :size="17" aria-hidden="true" />{{ $t("روند بازدید") }} {{ selectedName }}</h3><p>{{ $t("زمان تهران؛ هر بار باز شدن صفحه یک بازدید است.") }}</p></div><span class="badge">{{ $t(nf.format(report.traffic.pageViews)) }} {{ $t("بازدید") }}</span></div>
          <div v-if="report.traffic.pageViews" class="chart" role="img" :aria-label="$t(&quot;روند روزانهٔ بازدید صفحه&quot;)">
            <div v-for="day in report.traffic.daily" :key="day.day" class="day" :title="$t(`${dateLabel(day.day)}: ${nf.format(day.pageViews)} بازدید، ${nf.format(day.visitors)} بازدیدکننده`)">
              <span class="bar-value tabular">{{ $t(day.pageViews ? nf.format(day.pageViews) : '') }}</span>
              <div class="bar-track"><div class="bar" :style="{ height: `${day.pageViews / maxViews * 100}%` }" /></div>
              <span class="day-label tabular">{{ $t(dateLabel(day.day)) }}</span>
            </div>
          </div>
          <p v-else class="empty">{{ $t("در این بازه بازدیدی از صفحهٔ این نمایندگی ثبت نشده است.") }}</p>
          <p class="footnote">{{ $t("بازدید صفحهٔ مشترک یک محصول به نمایندگی خاصی نسبت داده نمی‌شود. آمار ریزمحصول‌ها و رزروها در") }} <NuxtLink to="/analytics/ecommerce">{{ $t("سنجش نمایندگی") }}</NuxtLink> {{ $t("است.") }}</p>
        </section>
      </template>

      <p v-if="attributionLoading" class="notice" role="status">{{ $t("در حال دریافت انتساب تعامل و خرید قطعی…") }}</p>
      <p v-if="attributionError" class="card error" role="alert">{{ $t(attributionError) }}</p>
      <p v-else-if="attribution && !attribution.verifiedAvailable" class="card notice">{{ $t("دادهٔ تطبیق نمایندگی و خرید قطعی در دسترس نیست. اتصال فقط‌خواندنی و نصب Viewهای انتساب باید فعال باشند؛ این وضعیت به معنی صفر خرید نیست.") }}</p>
      <section v-if="kind === 'store' && attribution?.verifiedAvailable" class="card" aria-labelledby="products-title">
        <div class="section-head"><div><h3 id="products-title"><Store :size="17" aria-hidden="true" />{{ $t("تعامل محصولات") }} {{ selectedName }}</h3><p>{{ $t("نمایش در فهرست، باز شدن جزئیات با انتخاب این فروشگاه و افزودن پیشنهاد فروشِ همین نمایندگی به سبد") }}</p></div><span class="badge">{{ $t(nf.format(attribution.products.length)) }} {{ $t("محصول دارای تعامل") }}</span></div>
        <p v-if="!attribution.products.length" class="empty">{{ $t("تعامل قابل انتسابی ثبت نشده است. نمایش و بازدید اختصاصی پس از انتشار نسخهٔ تازهٔ وب‌اپ جمع‌آوری می‌شوند.") }}</p>
        <div v-else class="table-wrap"><table><thead><tr><th>{{ $t("محصول") }}</th><th>{{ $t("نمایش در فهرست") }}</th><th>{{ $t("بازدید جزئیات") }}</th><th>{{ $t("افزودن به سبد") }}</th><th>{{ $t("واحد افزوده‌شده") }}</th></tr></thead><tbody>
          <tr v-for="product in attribution.products.slice(productPage * 25, (productPage + 1) * 25)" :key="product.productId"><th scope="row"><a class="product-link" :href="`https://app.pastil.pet/store/products/${product.productId}?storeId=${vendorId}`" target="_blank" rel="noopener noreferrer">{{ product.name }}</a></th><td class="tabular">{{ $t(nf.format(product.impressions)) }}</td><td class="tabular">{{ $t(nf.format(product.views)) }}</td><td class="tabular">{{ $t(nf.format(product.cartAdds)) }}</td><td class="tabular">{{ $t(nf.format(product.cartUnits)) }}</td></tr>
        </tbody></table></div>
        <div v-if="attribution.products.length > 25" class="product-pagination"><button class="copy" type="button" :disabled="productPage === 0" @click="productPage--">{{ $t("قبلی") }}</button><span>{{ $t(nf.format(productPage + 1)) }} {{ $t("از") }} {{ $t(nf.format(Math.ceil(attribution.products.length / 25))) }}</span><button class="copy" type="button" :disabled="(productPage + 1) * 25 >= attribution.products.length" @click="productPage++">{{ $t("بعدی") }}</button></div>
        <p class="footnote">{{ $t("کارت محصول پس از دیده‌شدن حداقل نیمی از آن یک نمایش می‌گیرد. بازدید مشترک بدون انتخاب فروشگاه به این نمایندگی نسبت داده نمی‌شود. مالک پیشنهاد فروش از کاتالوگ سمت سرور کنترل می‌شود.") }}</p>
      </section>

      <section class="card" aria-labelledby="links-title">
        <div class="section-head"><div><h3 id="links-title"><Link2 :size="17" aria-hidden="true" />{{ $t("لینک‌های اختصاصی") }} {{ selectedName }}</h3><p>{{ $t("برای هر محل انتشار، مانند اینستاگرام یا پیامک، یک لینک جدا بسازید.") }}</p></div><span v-if="report" class="badge">{{ $t(nf.format(report.traffic.referralVisitors)) }} {{ $t("بازدیدکننده از لینک") }}</span></div>
        <form class="create-link" @submit.prevent="createLink">
          <label class="name-field"><span class="sr-only">{{ $t("نام لینک") }}</span><input v-model="linkName" :placeholder="$t(&quot;نام لینک؛ مثلاً بیوی اینستاگرام&quot;)" maxlength="60" required :disabled="creating" /></label>
          <button class="primary" type="submit" :disabled="creating || !linkName.trim()"><Plus :size="15" aria-hidden="true" />{{ $t(creating ? 'در حال ذخیره…' : 'ساخت لینک') }}</button>
        </form>
        <p v-if="linkError" class="error" role="alert">{{ $t(linkError) }}</p>
        <p v-if="linksLoading" class="empty" role="status">{{ $t("در حال دریافت لینک‌ها…") }}</p>
        <div v-else-if="linkRows.length" class="table-wrap">
          <table><thead><tr><th>{{ $t("نام لینک") }}</th><th>{{ $t('ورودی لینک') }}</th><th>{{ $t("بازدیدکنندهٔ یکتا") }}</th><th>{{ $t("نشست") }}</th><th>{{ $t(kind === 'store' ? 'خرید قطعی' : 'رزرو قطعی') }}</th><th><span class="sr-only">{{ $t("کپی لینک") }}</span></th></tr></thead>
            <tbody><tr v-for="link in linkRows" :key="link.id">
              <th scope="row"><span>{{ link.synthetic ? $t(link.name) : link.name }}</span><span v-if="link.url" class="link-meta">{{ $t("صفحهٔ") }} {{ selectedName }}</span><span v-else class="link-meta">{{ $t("شناسهٔ لینک در این پنل تعریف نشده است") }}</span></th>
              <td class="tabular">{{ $t(link.stats ? nf.format(link.stats.entries) : '—') }}</td>
              <td class="tabular">{{ $t(link.stats ? nf.format(link.stats.visitors) : '—') }}</td>
              <td class="tabular">{{ $t(link.stats ? nf.format(link.stats.sessions) : '—') }}</td>
              <td class="tabular confirmed">{{ $t(link.purchases === null ? '—' : nf.format(link.purchases)) }}</td>
              <td><button v-if="link.url" class="copy" type="button" :aria-label="$t(`کپی ${link.name}`)" @click="copy(link)"><Check v-if="copiedId === link.id" :size="15" aria-hidden="true" /><Copy v-else :size="15" aria-hidden="true" /><span>{{ $t(copiedId === link.id ? 'کپی شد' : 'کپی') }}</span></button></td>
            </tr></tbody>
          </table>
        </div>
        <p v-else-if="!linkError" class="empty">{{ $t("هنوز لینکی برای این نمایندگی ساخته نشده است.") }}</p>
        <p v-if="report?.traffic.linksTruncated" class="notice">{{ $t("آمار ۵۰۰ لینک با بیشترین ورودی نمایش داده می‌شود؛ «—» برای لینک خارج از این فهرست به معنی صفر نیست.") }}</p>
        <p class="footnote">{{ $t("ورود زمانی ثبت می‌شود که مقصد باز شود و ردیابی مجاز باشد. هر بازدیدکننده در ستون یکتا یک بار شمرده می‌شود؛ یک بازدیدکننده می‌تواند از چند لینک وارد شود. دادهٔ لینک‌های جدید پس از انتشار نسخهٔ تازهٔ وب‌اپ جمع‌آوری می‌شود.") }}</p>
        <p class="footnote">{{ $t("انتساب خرید از آخرین لینک معتبرِ همان نوع نمایندگی در این مرورگر تا ۳۰ روز می‌آید و هنگام ایجاد پرداخت ثابت می‌شود. فقط اولین پرداخت موفق و اعمال‌شدهٔ سفارش یا رزروِ لغونشده شمرده می‌شود. بازهٔ خرید بر اساس زمان پرداخت است؛ پرداخت در انتظار، تلاش تکراری و پرداخت بدهی خرید تازه‌ای ایجاد نمی‌کنند. خریدهای قبل از فعال‌سازی انتساب قابل بازیابی نیستند.") }}</p>
        <p v-if="copyMessage" class="notice" role="status">{{ $t(copyMessage) }}</p>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ChartNoAxesColumnIncreasing, Check, Copy, Eye, Link2, MousePointer2, Plus, RefreshCw, Route, Store, Users } from 'lucide-vue-next'
import { KIND_LABEL, type VendorsReport, type VendorRow } from '~/composables/useBusiness'
const localeUi = useLocale()


interface LinkStats { linkId: string; entries: number; visitors: number; sessions: number }
interface Report { days: number; kind: string; vendorId: string; traffic: {
  pageViews: number; visitors: number; sessions: number; referralEntries: number; referralVisitors: number; referralSessions: number
  daily: { day: string; pageViews: number; visitors: number; sessions: number }[]; links: LinkStats[]; linksTruncated: boolean
} }
interface Link { synthetic?: boolean; id: string; name: string; url?: string }
interface Attribution { verifiedAvailable: boolean; products: { productId: string; name: string; impressions: number; views: number; cartAdds: number; cartUnits: number }[]; links: { linkId: string; purchases: number }[] }
definePageMeta({ title: 'بازدید و لینک نمایندگی' })
const nf = localeUi.numberFormatter()
const kinds = Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))
const kind = ref('store'), vendorId = ref(''), days = ref(7)
const vendors = ref<VendorRow[]>([]), vendorsLoading = ref(false), vendorsError = ref('')
const loading = ref(false), reportError = ref(''), report = ref<Report | null>(null)
const links = ref<Link[]>([]), linksLoading = ref(false), linkError = ref(''), linkName = ref(''), creating = ref(false)
const copiedId = ref(''), copyMessage = ref('')
const attribution = ref<Attribution | null>(null), attributionLoading = ref(false), attributionError = ref(''), productPage = ref(0)
let attributionRequest = 0
let reportRequest = 0, vendorsRequest = 0, linkRequest = 0
const vendorOptions = computed(() => [{ value: '', label: vendorsLoading.value ? 'در حال دریافت نمایندگی‌ها…' : 'انتخاب نمایندگی' }, ...vendors.value.map(row => ({
  value: String(row.facts.id), raw: true, label: row.facts.name || localeUi.t(`نمایندگی ${nf.format(row.facts.id)}`), detail: row.facts.city || '', searchText: String(row.facts.id),
}))])
const selectedName = computed(() => vendors.value.find(row => String(row.facts.id) === vendorId.value)?.facts.name || localeUi.t('نمایندگی'))
const maxViews = computed(() => Math.max(1, ...(report.value?.traffic.daily.map(day => day.pageViews) ?? [])))
const metrics = computed(() => report.value ? [
  { label: 'بازدید صفحه', value: report.value.traffic.pageViews, icon: Eye },
  { label: 'بازدیدکنندهٔ یکتا', value: report.value.traffic.visitors, icon: Users },
  { label: 'نشست صفحه', value: report.value.traffic.sessions, icon: Route },
  { label: 'ورود از لینک‌ها', value: report.value.traffic.referralEntries, icon: Link2 },
] : [])
const linkRows = computed(() => {
  const stats = new Map(report.value?.traffic.links.map(link => [link.linkId, link]) ?? [])
  const known = new Set(links.value.map(link => link.id))
  const observed = new Set([...(report.value?.traffic.links.map(link => link.linkId) ?? []), ...(attribution.value?.links.map(link => link.linkId) ?? [])])
  const purchases = new Map(attribution.value?.links.map(link => [link.linkId, link.purchases]) ?? [])
  return [...links.value, ...[...observed].filter(id => !known.has(id)).map(id => ({ id, synthetic: true, name: 'لینک ثبت‌شده در داده‌ها', url: undefined }))]
    .map(link => ({ ...link, stats: report.value ? stats.get(link.id) ?? (report.value.traffic.linksTruncated ? null : { linkId: link.id, entries: 0, visitors: 0, sessions: 0 }) : null,
      purchases: attribution.value?.verifiedAvailable ? purchases.get(link.id) ?? 0 : null }))
})
const dateLabel = (day: string) => localeUi.formatDate(new Date(`${day}T12:00:00+03:30`), { month: 'numeric', day: 'numeric', timeZone: 'Asia/Tehran' })
const selection = () => `${kind.value}:${vendorId.value}`
async function onError(error: unknown, fallback: string) {
  const err = error as { statusCode?: number; data?: { statusMessage?: string } }
  if (err.data?.statusMessage === 'vendor_not_eligible') return 'این نمایندگی فعال و احرازهویت‌شده نیست؛ فهرست نمایندگی‌ها را دوباره دریافت کنید.'
  if (err.statusCode === 401) await navigateTo('/login')
  return err.data?.statusMessage === 'analytics_api_not_loaded' ? 'برای نمایش این گزارش، نسخهٔ تازهٔ API تارانتولا باید منتشر شود.' : fallback
}
async function loadVendors() {
  const id = ++vendorsRequest
  vendorsLoading.value = true; vendorsError.value = ''; vendors.value = []
  try {
    const data = await $fetch<VendorsReport>('/api/business/vendors', { query: { kind: kind.value } })
    if (id === vendorsRequest) vendors.value = data.vendors.filter(row => row.facts.active && row.facts.approved === true)
  } catch (error) { if (id === vendorsRequest) vendorsError.value = await onError(error, 'فهرست نمایندگی‌ها در دسترس نیست. دریافت دوباره را بزنید.') }
  finally { if (id === vendorsRequest) vendorsLoading.value = false }
}
async function loadReport() {
  const id = ++reportRequest
  report.value = null; reportError.value = ''; loading.value = false
  if (!vendorId.value) return
  loading.value = true
  try {
    const data = await $fetch<Report>('/api/analytics/vendor-traffic', { query: { kind: kind.value, vendorId: vendorId.value, days: days.value } })
    if (id === reportRequest) report.value = data
  } catch (error) { if (id === reportRequest) reportError.value = await onError(error, 'گزارش بازدید در دسترس نیست. دریافت دوباره را بزنید.') }
  finally { if (id === reportRequest) loading.value = false }
}
async function loadLinks() {
  const id = ++linkRequest
  links.value = []; linkError.value = ''; linksLoading.value = false
  if (!vendorId.value) return
  linksLoading.value = true
  try {
    const data = await $fetch<Link[]>('/api/vendor-links', { query: { kind: kind.value, vendorId: vendorId.value } })
    if (id === linkRequest) links.value = data
  } catch (error) { if (id === linkRequest) linkError.value = await onError(error, 'لینک‌های ذخیره‌شده در دسترس نیستند.') }
  finally { if (id === linkRequest) linksLoading.value = false }
}
async function loadAttribution() {
  const id = ++attributionRequest
  attribution.value = null; attributionError.value = ''; attributionLoading.value = false; productPage.value = 0
  if (!vendorId.value) return
  attributionLoading.value = true
  try {
    const data = await $fetch<Attribution>('/api/analytics/vendor-attribution', { query: { kind: kind.value, vendorId: vendorId.value, days: days.value } })
    if (id === attributionRequest) attribution.value = data
  } catch (error) { if (id === attributionRequest) attributionError.value = await onError(error, 'گزارش انتساب خرید و تعامل در دسترس نیست.') }
  finally { if (id === attributionRequest) attributionLoading.value = false }
}
async function createLink() {
  if (creating.value || !vendorId.value || !linkName.value.trim()) return
  const target = selection()
  creating.value = true; linkError.value = ''
  try {
    const link = await $fetch<Link>('/api/vendor-links', { method: 'POST', body: { kind: kind.value, vendorId: vendorId.value, name: linkName.value.trim() } })
    if (target !== selection()) return
    links.value.push(link); linkName.value = ''
    await copy(link)
  } catch (error) {
    if (target === selection()) linkError.value = await onError(error, 'ساخت لینک انجام نشد؛ نام تکراری نباشد و اتصال کاتالوگ برقرار باشد.')
  } finally { creating.value = false }
}
async function copy(link: Link) {
  if (!link.url) return
  try { await navigator.clipboard.writeText(link.url); copiedId.value = link.id; copyMessage.value = 'لینک کپی شد.' }
  catch { copyMessage.value = `کپی خودکار انجام نشد. لینک: ${link.url}` }
}
function refresh() { if (!vendors.value.length) void loadVendors(); void loadReport(); void loadLinks(); void loadAttribution() }
watch(kind, () => { vendorId.value = ''; linkName.value = ''; copyMessage.value = ''; void loadVendors() }, { flush: 'sync' })
watch(vendorId, () => { copyMessage.value = ''; linkName.value = ''; void loadReport(); void loadLinks(); void loadAttribution() })
watch(days, () => { void loadReport(); void loadAttribution() })
onMounted(loadVendors)
onBeforeUnmount(() => { reportRequest++; vendorsRequest++; linkRequest++; attributionRequest++ })
</script>

<style scoped>
.page { max-width: 1180px; margin-inline: auto; display: grid; gap: 16px; }
.intro, .section-head { display: flex; justify-content: space-between; align-items: center; gap: 14px; flex-wrap: wrap; }
h2 { font-size: var(--t-large-title); font-weight: 500; } h3 { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; }
.intro p, .section-head p { color: var(--label-3); font-size: 12px; margin-top: 6px; line-height: 1.8; }
button, input { font: inherit; font-size: 12px; } button { cursor: pointer; } button:disabled { cursor: default; opacity: .55; }
button:focus-visible, input:focus-visible { outline: 2px solid var(--tint); outline-offset: 3px; }
.period { display: flex; padding: 3px; border: 1px solid var(--separator-soft); border-radius: 10px; }
.period button { background: transparent; color: var(--label-2); border: 0; padding: 7px 11px; border-radius: 7px; }
.period button.active, .primary { background: var(--tint); color: var(--on-tint); }
.card { padding: 20px; } .selection { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
.selection-icon { width: 42px; height: 42px; border-radius: 13px; background: rgb(255 106 0 / .1); color: var(--tint); display: grid; place-items: center; }
.selection label { min-width: 160px; display: grid; gap: 7px; } .selection label > span { color: var(--label-3); font-size: 11px; }
.selection .vendor-picker { flex: 1; min-width: 220px; } .refresh { align-self: end; height: 38px; width: 38px; border: 1px solid var(--separator-soft); color: var(--label-2); background: transparent; border-radius: 10px; }
.wide { width: 100%; } .kpis { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 12px; }
.kpi { display: grid; grid-template-columns: 20px 1fr; gap: 12px 8px; align-items: center; } .kpi svg { color: var(--label-3); } .kpi span { color: var(--label-2); font-size: 12px; }
.kpi strong { grid-column: 1 / -1; color: var(--tint); font-size: 25px; font-weight: 500; }
.badge { font-size: 11px; color: var(--tint); border: 1px solid rgb(255 106 0 / .16); border-radius: 20px; padding: 5px 10px; }
.chart { height: 190px; display: flex; gap: 7px; align-items: end; margin-top: 18px; overflow-x: auto; padding-bottom: 5px; }
.day { flex: 1; min-width: 26px; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 8px; }
.bar-track { width: 100%; flex: 1; display: flex; align-items: end; justify-content: center; } .bar { width: 65%; max-width: 32px; background: linear-gradient(0deg, rgb(255 106 0 / .3), var(--tint)); border-radius: 5px 5px 0 0; }
.bar-value, .day-label { color: var(--label-3); font-size: 10px; white-space: nowrap; } .bar-value { min-height: 15px; color: var(--label-2); }
.footnote { font-size: 11px; line-height: 1.9; margin-top: 18px; color: var(--label-3); } a { color: var(--tint); text-decoration: none; }
.create-link { display: flex; gap: 10px; margin-block: 18px; } .name-field { flex: 1; min-width: 0; }
input { width: 100%; height: 40px; padding: 0 12px; background: var(--surface-1); border: 1px solid var(--separator-soft); border-radius: 10px; color: var(--label); }
.primary, .copy { display: inline-flex; gap: 7px; align-items: center; justify-content: center; border-radius: 10px; padding: 9px 12px; border: 0; white-space: nowrap; }
.copy { background: transparent; color: var(--label-2); border: 1px solid var(--separator-soft); font-size: 11px; }
.table-wrap { overflow-x: auto; } table { width: 100%; border-collapse: collapse; font-size: 12px; min-width: 550px; }
th { font-weight: 500; text-align: start; font-size: 11px; color: var(--label-3); } td, th { padding: 13px 8px; }
tbody th, tbody td { border-top: 1px solid var(--separator-soft); } tbody th { color: var(--label); font-size: 12px; }
.link-meta { display: block; margin-top: 5px; font-size: 10px; color: var(--label-3); font-weight: 400; }
.confirmed { color: var(--ok); } .product-link { color: var(--label-2); line-height: 1.8; } .product-link:hover { color: var(--tint-text); }
.product-pagination { display: flex; align-items: center; justify-content: flex-end; gap: 12px; margin-top: 14px; color: var(--label-3); font-size: 11px; }
.empty { color: var(--label-3); padding: 30px 16px; text-align: center; font-size: 12px; line-height: 1.9; } .empty svg { color: var(--tint); margin-bottom: 8px; }
.error { color: #ffb199; font-size: 12px; line-height: 1.8; } .notice { color: var(--label-2); font-size: 12px; overflow-wrap: anywhere; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; }
@media (max-width: 700px) { .card { padding: 16px; } .kpis { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 10px; } .selection { gap: 12px; } .selection-icon { display: none; } .selection label { flex: 1; min-width: 120px; } .selection .vendor-picker { min-width: 100%; order: 3; } .refresh { margin-inline-start: auto; } .kpi strong { font-size: 23px; } }
@media (max-width: 400px) { .create-link { flex-wrap: wrap; } .name-field { min-width: 100%; } .primary { width: 100%; } }
</style>
