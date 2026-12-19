<template>
  <div class="page">
    <header class="intro">
      <div><h2 class="large-title">{{ $t("سنجش نمایندگی") }}</h2><p class="sub">{{ $t("محصولات و خدمات نمایندگی‌های فعال و احرازهویت‌شده") }}</p></div>
      <div class="controls">
        <SearchableSelect v-model="kind" :label="$t(&quot;نوع نمایندگی&quot;)" :options="kinds" :searchable="false" />
        <div class="period" :aria-label="$t(&quot;بازه زمانی&quot;)">
          <button v-for="option in [7, 30]" :key="option" type="button" :class="{ active: days === option }"
            :aria-pressed="days === option" @click="days = option">{{ $t('{0} روز', [nf.format(option)]) }}</button>
        </div>
      </div>
    </header>
    <div v-if="loading" class="card message" role="status">{{ $t("در حال دریافت گزارش") }} {{ $t(kindLabel) }}…</div>
    <div v-else-if="errorMessage" class="card message" role="alert"><span>{{ $t(errorMessage) }}</span><button @click="load">{{ $t("تلاش دوباره") }}</button></div>
    <template v-else>
      <div v-if="kind === 'store' && summary" class="kpis">
        <div class="card kpi"><span>{{ $t("مشاهدهٔ کالا") }}</span><strong>{{ $t(report?.businessAvailable ? nf.format(eligibleProductTotals.views) : '—') }}</strong></div>
        <div class="card kpi"><span>{{ $t("افزودن به سبد") }}</span><strong>{{ $t(report?.businessAvailable ? nf.format(eligibleProductTotals.cartAdds) : '—') }}</strong></div>
        <div class="card kpi"><span>{{ $t("واحد کالای خریداری‌شده") }}</span><strong>{{ $t(report?.businessAvailable ? nf.format(eligibleProductTotals.units) : '—') }}</strong></div>
        <div class="card kpi"><span>{{ $t("پرداخت تأییدشده") }}</span><strong>{{ $t(summary.verifiedCommerce ? nf.format(summary.verifiedCommerce.purchases) : '—') }}</strong></div>
        <div class="card kpi"><span>{{ $t("بازپرداخت تأییدشده") }}</span><strong>{{ $t(summary.verifiedCommerce ? nf.format(summary.verifiedCommerce.refunds) : '—') }}</strong></div>
      </div>
      <div v-else-if="kind !== 'store' && report" class="kpis service-kpis">
        <div class="card kpi"><span>{{ $t("رزرو پرداخت‌شده") }}</span><strong>{{ $t(report.businessAvailable ? nf.format(report.bookings) : '—') }}</strong></div>
        <div class="card kpi"><span>{{ $t("خدمت / بستهٔ رزروشده") }}</span><strong>{{ $t(report.businessAvailable ? nf.format(report.services.length) : '—') }}</strong></div>
        <div class="card kpi"><span>{{ $t("نمایندگی دارای رزرو") }}</span><strong>{{ $t(report.businessAvailable ? nf.format(serviceVendors.length - 1) : '—') }}</strong></div>
      </div>
      <section class="card ranking" aria-labelledby="ranking-title">
        <div class="section-header">
          <div class="section-heading">
            <span class="section-icon"><component :is="kind === 'store' ? Package : CalendarCheck" :size="20" :stroke-width="1.7" aria-hidden="true" /></span>
            <div><h3 id="ranking-title">{{ $t(kind === 'store' ? 'عملکرد محصولات' : `خدمات پررزرو ${kindLabel}`) }}</h3>
              <p class="hint">{{ $t(kind === 'store' ? 'از اولین مشاهده تا خرید؛ عملکرد هر محصول در یک نگاه' : 'خدمات و بسته‌های محبوب بر اساس رزروهای پرداخت‌شده و لغونشده') }}</p></div>
          </div>
          <div class="section-meta">
            <button v-if="hasFilters" type="button" class="reset-filters" @click="resetFilters"><RotateCcw :size="13" aria-hidden="true" />{{ $t("پاک‌کردن فیلترها") }}</button>
            <span v-if="report" class="result-count"><Layers :size="13" aria-hidden="true" /><b class="tabular">{{ $t(nf.format(filteredRows.length)) }}</b>{{ $t(kind === 'store' ? 'محصول' : 'خدمت / بسته') }}</span>
          </div>
        </div>
        <p v-if="detailNotice" class="notice" role="status">{{ $t(detailNotice) }}</p>
        <p v-else-if="report && !report.businessAvailable" class="notice" role="status">{{ $t(kind === 'store' ? 'تطبیق نمایندگی‌های تأییدشده در دسترس نیست؛ آمار نامشخص نمایش داده نمی‌شود.' : 'گزارش رزروهای این بخش فعلاً در دسترس نیست.') }}</p>
        <div class="table-controls">
          <div class="search">
            <Search :size="17" :stroke-width="1.7" aria-hidden="true" />
            <input v-model="search" type="search" :aria-label="$t(&quot;جست‌وجو در گزارش&quot;)" :placeholder="$t(kind === 'store' ? 'جست‌وجوی نام یا کد کالا…' : 'جست‌وجوی خدمت، بسته یا نمایندگی…')" />
            <button v-if="search" type="button" class="clear-search" :aria-label="$t(&quot;پاک‌کردن جست‌وجو&quot;)" @click="search = ''"><X :size="15" aria-hidden="true" /></button>
          </div>
          <div class="sort-control">
            <component :is="kind === 'store' ? ArrowDownWideNarrow : Store" :size="15" class="sort-icon" aria-hidden="true" />
            <SearchableSelect v-if="kind === 'store'" v-model="sort" :label="$t(&quot;مرتب‌سازی محصولات&quot;)" :options="sortOptions" :searchable="false" />
            <SearchableSelect v-else v-model="serviceVendor" :label="$t(&quot;نمایندگی&quot;)" :options="serviceVendors" :search-placeholder="$t(&quot;جست‌وجوی نمایندگی…&quot;)" />
          </div>
        </div>
        <div v-if="kind === 'store'" class="filters" :aria-label="$t(&quot;فیلتر عملکرد کالا&quot;)">
          <button v-for="option in productFilters" :key="option.value" type="button" :class="{ active: productFilter === option.value }"
            :aria-pressed="productFilter === option.value" @click="productFilter = option.value">
            <component :is="option.icon" :size="15" :stroke-width="1.7" aria-hidden="true" /><span>{{ $t(option.label) }}</span><span v-if="report" class="filter-count tabular">{{ $t(nf.format(productCounts[option.value] ?? 0)) }}</span>
          </button>
        </div>
        <div v-if="pagedRows.length" class="table-wrap">
          <table v-if="kind === 'store'" class="product-table">
            <thead><tr><th scope="col"><span class="column-label"><Package :size="14" aria-hidden="true" />{{ $t("محصول") }}</span></th><th scope="col"><span class="column-label"><Eye :size="14" aria-hidden="true" />{{ $t("مشاهده") }}</span></th><th scope="col"><span class="column-label"><ShoppingCart :size="14" aria-hidden="true" />{{ $t("افزودن به سبد") }}</span></th><th scope="col"><span class="column-label"><ShoppingBag :size="14" aria-hidden="true" />{{ $t("تعداد خرید") }}</span></th><th scope="col"><span class="column-label"><ClipboardCheck :size="14" aria-hidden="true" />{{ $t("سفارش قطعی") }}</span></th></tr></thead>
            <tbody><tr v-for="(item, index) in pagedProducts" :key="item.productId" :class="{ 'leading-row': page === 1 && index === 0 }">
              <td class="name-cell">
                <div class="product-identity">
                  <span class="row-rank tabular" :class="{ 'top-rank': page === 1 && index < 3 }" :aria-label="$t(`رتبهٔ ${nf.format((page - 1) * 25 + index + 1)}`)">{{ $t(nf.format((page - 1) * 25 + index + 1)) }}</span>
                  <span class="product-avatar"><Package :size="19" :stroke-width="1.5" aria-hidden="true" /></span>
                  <div class="product-copy">
                    <a v-if="productLink(item.productId)" :href="productLink(item.productId)" target="_blank" rel="noopener noreferrer" class="product-name">{{ item.name }}<ExternalLink :size="12" class="open-product" aria-hidden="true" /></a>
                    <span v-else class="product-name">{{ item.name }}</span>
                    <span class="product-code"><Hash :size="11" aria-hidden="true" /><span dir="ltr">{{ $t(item.productId) }}</span></span>
                  </div>
                </div>
              </td>
              <td :data-label="$t(&quot;مشاهده&quot;)"><div class="views-metric" :class="{ 'is-zero': !item.views }"><span class="metric-number tabular">{{ $t(nf.format(item.views)) }}</span><span class="view-track" aria-hidden="true"><i :style="{ inlineSize: `${item.views / maxProductViews * 100}%` }" /></span></div></td>
              <td :data-label="$t(&quot;افزودن به سبد&quot;)"><span class="metric-pill cart-metric" :class="{ 'is-active': item.cartAdds > 0, 'is-zero': !item.cartAdds }"><ShoppingCart :size="13" aria-hidden="true" /><span class="tabular">{{ $t(nf.format(item.cartAdds)) }}</span></span><small>{{ $t(nf.format(item.cartUnits)) }} {{ $t("واحد کالا") }}</small></td>
              <td :data-label="$t(&quot;تعداد خرید&quot;)"><span class="metric-pill purchase-metric" :class="{ 'is-active': purchased(item) > 0, 'is-zero': !purchased(item) }"><ShoppingBag :size="13" aria-hidden="true" /><span class="tabular">{{ $t(nf.format(purchased(item))) }}</span></span><small class="purchase-source"><BadgeCheck v-if="item.confirmedUnits !== null && purchased(item) > 0" :size="11" aria-hidden="true" />{{ $t(item.confirmedUnits === null ? 'از رویداد خرید' : 'تأییدشده') }}</small></td>
              <td :data-label="$t(&quot;سفارش قطعی&quot;)"><span class="metric-pill orders-metric" :class="{ 'is-zero': !item.confirmedOrders }"><ClipboardCheck :size="13" aria-hidden="true" /><span class="tabular">{{ $t(item.confirmedOrders === null ? '—' : nf.format(item.confirmedOrders)) }}</span></span></td>
            </tr></tbody>
          </table>
          <table v-else class="service-table">
            <thead><tr><th scope="col"><span class="column-label"><CalendarCheck :size="14" aria-hidden="true" />{{ $t("خدمت / دوره") }}</span></th><th scope="col"><span class="column-label"><Layers :size="14" aria-hidden="true" />{{ $t("بسته") }}</span></th><th scope="col"><span class="column-label"><Store :size="14" aria-hidden="true" />{{ $t("نمایندگی") }}</span></th><th scope="col"><span class="column-label"><BadgeCheck :size="14" aria-hidden="true" />{{ $t("تعداد رزرو") }}</span></th></tr></thead>
            <tbody><tr v-for="(item, index) in pagedServices" :key="`${item.vendorId}:${item.serviceId}:${item.packageId}`" :class="{ 'leading-row': page === 1 && index === 0 }">
              <td class="name-cell"><div class="product-identity"><span class="row-rank tabular" :class="{ 'top-rank': page === 1 && index < 3 }">{{ $t(nf.format((page - 1) * 25 + index + 1)) }}</span><span class="product-avatar"><CalendarCheck :size="19" :stroke-width="1.5" aria-hidden="true" /></span><span class="product-name">{{ item.serviceName }}</span></div></td>
              <td :data-label="$t(&quot;بسته&quot;)">{{ item.packageName || $t('—') }}</td><td :data-label="$t(&quot;نمایندگی&quot;)"><span class="vendor-name"><Store :size="13" aria-hidden="true" />{{ item.vendorName }}</span></td><td :data-label="$t(&quot;تعداد رزرو&quot;)"><span class="metric-pill purchase-metric is-active"><CalendarCheck :size="13" aria-hidden="true" /><span class="tabular">{{ $t(nf.format(item.bookings)) }}</span></span></td>
            </tr></tbody>
          </table>
        </div>
        <div v-else-if="report && (kind === 'store' || report.businessAvailable)" class="empty"><span class="empty-icon"><SearchX :size="26" :stroke-width="1.4" aria-hidden="true" /></span><p>{{ $t(search || productFilter !== 'all' || serviceVendor !== 'all' ? 'موردی با این فیلترها پیدا نشد.' : 'هنوز فعالیتی در این بازه ثبت نشده است.') }}</p><button v-if="hasFilters" type="button" class="reset-filters" @click="resetFilters">{{ $t("نمایش همهٔ موارد") }}<RotateCcw :size="13" aria-hidden="true" /></button></div>
        <nav v-if="pageCount > 1" class="pagination" :aria-label="$t(&quot;صفحه‌های گزارش&quot;)"><button :disabled="page === 1" @click="page--"><ChevronRight :size="15" class="flow-arrow" aria-hidden="true" />{{ $t("قبلی") }}</button><span>{{ $t(nf.format(page)) }} {{ $t("از") }} {{ $t(nf.format(pageCount)) }}</span><button :disabled="page === pageCount" @click="page++">{{ $t("بعدی") }}<ChevronLeft :size="15" class="flow-arrow" aria-hidden="true" /></button></nav>
        <p v-if="kind === 'store'" class="hint footnote"><Info :size="14" aria-hidden="true" /><span>{{ $t("فقط کالاها و پیشنهادهای فروشِ نمایندگی‌های فعال، تأییدشده و حذف‌نشده در گزارش هستند.") }}</span></p>
        <p v-if="kind === 'store' && report?.businessAvailable" class="hint footnote"><BadgeCheck :size="14" aria-hidden="true" /><span>{{ $t("خرید تأییدشده، تعداد باقی‌ماندهٔ کالا در سفارش‌های پرداخت‌شده است؛ کالاهای حذف‌شده و سفارش‌های لغوشده در آن نیستند.") }}</span></p>
        <p v-if="kind !== 'store' && report?.businessAvailable" class="hint footnote"><Info :size="14" aria-hidden="true" /><span>{{ $t("یک رزرو می‌تواند چند خدمت داشته باشد؛ جمع ردیف‌ها لزوماً برابر تعداد رزرو یکتا نیست.") }}</span></p>
      </section>
      <section v-if="kind === 'store' && summary?.verifiedCommerce" class="card">
        <h3>{{ $t("خرید و بازپرداخت تأییدشدهٔ سرور") }}</h3><p class="hint">{{ $t("مبالغ به تومان") }}</p>
        <div class="money"><div><span>{{ $t("مبلغ خرید") }}</span><strong>{{ $t(nf.format(summary.verifiedCommerce.purchaseValue)) }}</strong></div><div><span>{{ $t("مبلغ بازپرداخت") }}</span><strong>{{ $t(nf.format(summary.verifiedCommerce.refundValue)) }}</strong></div><div><span>{{ $t("خالص") }}</span><strong>{{ $t(nf.format(summary.verifiedCommerce.purchaseValue - summary.verifiedCommerce.refundValue)) }}</strong></div></div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ArrowDownWideNarrow, BadgeCheck, CalendarCheck, ChevronLeft, ChevronRight, ClipboardCheck, ExternalLink, Eye, Hash, Info, Layers, LayoutGrid, Package, RotateCcw, Search, SearchX, ShoppingBag, ShoppingCart, Store, X } from 'lucide-vue-next'
const localeUi = useLocale()

interface Product { productId: string; name: string; resolved: boolean; views: number; cartAdds: number; cartUnits: number; purchaseEvents: number; purchasedUnits: number; confirmedOrders: number | null; confirmedUnits: number | null }
interface Service { vendorId: number; vendorName: string; serviceId: number; serviceName: string; packageId: number; packageName: string; bookings: number }
interface Report { kind: string; businessAvailable: boolean; products: Product[]; bookings: number; services: Service[] }
interface Summary { itemViews: number; cartAdds: number; checkouts: number; verifiedCommerce: { purchases: number; refunds: number; purchaseValue: number; refundValue: number } | null }
definePageMeta({ title: 'سنجش نمایندگی' })
const nf = localeUi.numberFormatter()
const kinds = [{ value: 'store', label: 'فروشگاه' }, { value: 'clinic', label: 'کلینیک' }, { value: 'groomer', label: 'آرایشگاه' }, { value: 'coach', label: 'مربی' }, { value: 'school', label: 'مدرسه' }, { value: 'pansion', label: 'پانسیون' }]
const sortOptions = [{ value: 'views', label: 'بیشترین مشاهده' }, { value: 'cartAdds', label: 'بیشترین افزودن به سبد' }, { value: 'purchases', label: 'بیشترین خرید' }]
const productFilters = [{ value: 'all', label: 'همهٔ محصولات', icon: LayoutGrid }, { value: 'viewed', label: 'مشاهده‌شده', icon: Eye }, { value: 'cart', label: 'افزوده‌شده به سبد', icon: ShoppingCart }, { value: 'purchased', label: 'خریداری‌شده', icon: ShoppingBag }]
const kind = ref('store'), days = ref(7), search = ref(''), sort = ref('views'), productFilter = ref('all'), serviceVendor = ref('all'), page = ref(1)
const report = ref<Report | null>(null), summary = ref<Summary | null>(null), loading = ref(true), errorMessage = ref(''), detailNotice = ref('')
let requestId = 0
const kindLabel = computed(() => localeUi.t(kinds.find(item => item.value === kind.value)?.label ?? ''))
const normalize = (value: string) => value.normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLocaleLowerCase('fa')
const purchased = (item: Product) => item.confirmedUnits ?? item.purchasedUnits
const maxProductViews = computed(() => (report.value?.products ?? []).reduce((max, item) => Math.max(max, item.views), 1))
const productCounts = computed<Record<string, number>>(() => {
  const products = report.value?.products ?? []
  return { all: products.length, viewed: products.filter(item => item.views > 0).length, cart: products.filter(item => item.cartAdds > 0).length, purchased: products.filter(item => purchased(item) > 0).length }
})
const hasFilters = computed(() => Boolean(search.value || productFilter.value !== 'all' || serviceVendor.value !== 'all' || (kind.value === 'store' && sort.value !== 'views')))
function resetFilters() { search.value = ''; productFilter.value = 'all'; serviceVendor.value = 'all'; sort.value = 'views' }
const productLink = (id: string) => /^\d+$/.test(id) ? `https://app.pastil.pet/store/products/${id}` : undefined
const serviceVendors = computed(() => [{ value: 'all', label: 'همهٔ نمایندگی‌ها' }, ...Array.from(new Map<number, { value: string; label: string }>((report.value?.services ?? []).map(item => [item.vendorId, { value: String(item.vendorId), label: item.vendorName, raw: true }] as const)).values())])
const filteredProducts = computed(() => (report.value?.products ?? []).filter(item => {
  const matches = normalize(`${item.name} ${item.productId}`).includes(normalize(search.value))
  return matches && (productFilter.value === 'all' || (productFilter.value === 'viewed' && item.views > 0) || (productFilter.value === 'cart' && item.cartAdds > 0) || (productFilter.value === 'purchased' && purchased(item) > 0))
}).sort((a, b) => (sort.value === 'purchases' ? purchased(b) - purchased(a) : sort.value === 'cartAdds' ? b.cartAdds - a.cartAdds : b.views - a.views) || a.name.localeCompare(b.name, 'fa')))
const filteredServices = computed(() => (report.value?.services ?? []).filter(item => (serviceVendor.value === 'all' || String(item.vendorId) === serviceVendor.value) && normalize(`${item.serviceName} ${item.packageName} ${item.vendorName}`).includes(normalize(search.value))).sort((a, b) => b.bookings - a.bookings))
const filteredRows = computed(() => kind.value === 'store' ? filteredProducts.value : filteredServices.value)
const pageCount = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / 25)))
const pagedProducts = computed(() => filteredProducts.value.slice((page.value - 1) * 25, page.value * 25))
const pagedServices = computed(() => filteredServices.value.slice((page.value - 1) * 25, page.value * 25))
const pagedRows = computed(() => kind.value === 'store' ? pagedProducts.value : pagedServices.value)
const eligibleProductTotals = computed(() => (report.value?.products ?? []).reduce((sum, item) => ({ views: sum.views + item.views, cartAdds: sum.cartAdds + item.cartAdds, units: sum.units + (item.confirmedUnits ?? 0) }), { views: 0, cartAdds: 0, units: 0 }))
async function load() {
  const id = ++requestId, requestedKind = kind.value
  loading.value = true; errorMessage.value = ''; detailNotice.value = ''; report.value = null; summary.value = null
  try {
    const [details, totals] = await Promise.allSettled([
      $fetch<Report>('/api/analytics/vendor-performance', { query: { days: days.value, kind: requestedKind } }),
      requestedKind === 'store' ? $fetch<Summary>('/api/analytics/ecommerce', { query: { days: days.value } }) : Promise.resolve(null),
    ])
    if (id !== requestId) return
    if (totals.status === 'fulfilled') summary.value = totals.value
    if (details.status === 'fulfilled') report.value = { ...details.value, products: details.value.businessAvailable ? details.value.products.filter(item => item.resolved) : [] }
    else if (requestedKind === 'store' && summary.value) detailNotice.value = 'برای نمایش آمار صرفاً از نمایندگی‌های فعال و احرازهویت‌شده، نسخهٔ تازهٔ API تارانتولا باید منتشر شود.'
    else throw details.reason
  } catch (error) {
    if (id !== requestId) return
    const err = error as { statusCode?: number; statusMessage?: string; data?: { statusMessage?: string } }
    if (err.statusCode === 401) { await navigateTo('/login'); return }
    errorMessage.value = err.data?.statusMessage === 'analytics_api_not_loaded' || err.statusMessage === 'analytics_api_not_loaded' ? 'نسخهٔ فعلی سرور هنوز گزارش سنجش نمایندگی را ندارد.' : 'دریافت گزارش انجام نشد.'
  } finally { if (id === requestId) loading.value = false }
}
watch([search, sort, productFilter, serviceVendor], () => { page.value = 1 })
watch(kind, () => { search.value = ''; serviceVendor.value = 'all'; productFilter.value = 'all'; page.value = 1; void load() })
watch(days, () => { page.value = 1; void load() })
onMounted(load)
</script>

<style scoped>
.page { max-width: 1180px; margin-inline: auto; display: grid; gap: 16px; }
.intro, .controls, .section-header, .table-controls, .pagination { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.large-title { font-size: var(--t-large-title); font-weight: 600; }
.sub, .hint, .result-count, .footnote { color: var(--label-3); font-size: var(--t-footnote); line-height: 1.8; }
.sub, .hint { margin-block-start: 4px; }
.controls :deep(.searchable-select) { min-width: 145px; }
.period { display: flex; padding: 3px; border: 1px solid var(--separator-soft); border-radius: 10px; }
button { font: inherit; cursor: pointer; }
.period button, .filters button { border: 0; border-radius: 7px; background: none; color: var(--label-2); padding: 7px 12px; min-height: 44px; font-size: var(--t-subhead); }
.period button.active, .filters button.active { background: var(--tint); color: var(--on-tint); }
.card { padding: 20px; min-width: 0; }
h3 { font-size: var(--t-headline); font-weight: 600; }
.kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; }
.service-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.kpi, .money > div { display: grid; gap: 8px; }
.kpi > span, .money span { color: var(--label-2); font-size: var(--t-footnote); }
.kpi strong { color: var(--tint); font-size: var(--t-title-1); font-weight: 500; font-variant-numeric: tabular-nums; }
.table-controls { margin-block-start: 18px; justify-content: start; }
.table-controls :deep(.searchable-select) { min-width: 190px; }
.search { flex: 1 1 230px; }
.search input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid var(--separator-soft); border-radius: 10px; background: transparent; color: var(--label); font: inherit; font-size: var(--t-subhead); }
.search input:focus-visible { outline: 2px solid var(--tint); outline-offset: 2px; }
.filters { display: flex; gap: 4px; flex-wrap: wrap; margin-block: 12px; }
.filters button { font-size: var(--t-footnote); }
.table-wrap { overflow-x: auto; margin-block-start: 12px; }
table { width: 100%; border-collapse: collapse; font-size: var(--t-subhead); }
th { padding: 12px; text-align: start; font-size: var(--t-footnote); font-weight: 500; color: var(--label-3); white-space: nowrap; }
td { padding: 14px 12px; border-block-start: 1px solid var(--separator-soft); vertical-align: middle; }
td:not(.name-cell) { white-space: nowrap; }
.name-cell { min-width: 180px; line-height: 1.7; }
.name-cell a { color: var(--label); text-decoration: none; }
.name-cell a:hover { color: var(--tint-text); }
td small { display: block; color: var(--label-3); font-size: var(--t-caption); margin-block-start: 4px; }
.name-cell small { text-align: start; direction: ltr; unicode-bidi: isolate; }
.highlight { color: var(--tint-text); }
.empty { padding-block: 30px; text-align: center; color: var(--label-3); font-size: var(--t-subhead); }
.notice { color: var(--label-2); font-size: var(--t-footnote); line-height: 1.9; margin-block-start: 14px; padding: 10px 12px; border-inline-start: 2px solid var(--tint); background: var(--surface-2); border-radius: 6px; }
.message { color: var(--label-2); font-size: var(--t-subhead); display: flex; justify-content: space-between; }
.message button { background: none; border: 0; color: var(--tint-text); }
.pagination { margin-block-start: 16px; justify-content: center; font-size: var(--t-footnote); color: var(--label-2); }
.pagination button { min-height: 44px; border: 1px solid var(--separator-soft); border-radius: 8px; background: none; color: var(--label); padding-inline: 14px; }
.pagination button:disabled { opacity: .4; cursor: default; }
.money { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-block-start: 16px; }
.money strong { color: var(--tint-text); font-size: var(--t-title-2); font-weight: 500; font-variant-numeric: tabular-nums; }
.footnote { margin-block-start: 12px; }
@media (max-width: 900px) { .kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 600px) { .card { padding: 16px; } .controls { width: 100%; } .kpis, .money { grid-template-columns: repeat(2, minmax(0, 1fr)); } .service-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } .table-controls :deep(.searchable-select) { width: 100%; } .name-cell { min-width: 150px; } }

.ranking { padding: 22px; }
.section-heading, .section-meta, .section-icon, .result-count, .reset-filters, .column-label, .product-identity, .product-avatar, .product-code, .metric-pill, .vendor-name { display: flex; align-items: center; }
.section-heading { gap: 12px; min-width: 0; }
.section-icon { flex: 0 0 42px; height: 42px; justify-content: center; color: var(--tint-text); background: var(--tint-fill); border: 1px solid rgb(255 106 0 / .14); border-radius: 13px; }
.section-heading h3 { font-weight: 500; }
.section-heading .hint { margin-block-start: 5px; }
.section-meta { gap: 10px; margin-inline-start: auto; }
.ranking .result-count { gap: 7px; padding: 6px 10px; color: var(--label-2); background: rgb(255 255 255 / .035); border: 1px solid var(--separator-soft); border-radius: var(--r-pill); white-space: nowrap; }
.result-count b { color: var(--label); font-weight: 500; }
.reset-filters { justify-content: center; gap: 6px; min-height: 44px; padding-inline: 7px; border: 0; background: none; color: var(--label-3); font-size: var(--t-footnote); }
.reset-filters:hover { color: var(--tint-text); }
.ranking .table-controls { gap: 10px; margin-block-start: 22px; }
.ranking .search { display: flex; align-items: center; gap: 10px; min-height: 44px; padding-inline: 12px 0; border: 1px solid var(--separator-soft); border-radius: 10px; background: rgb(0 0 0 / .10); color: var(--label-3); transition: border-color .15s ease, background .15s ease; }
.ranking .search:focus-within { border-color: var(--tint); background: rgb(255 106 0 / .025); outline: 2px solid rgb(255 106 0 / .12); outline-offset: 2px; }
.ranking .search > svg { flex-shrink: 0; }
.ranking .search input { flex: 1; min-width: 0; min-height: 44px; width: 0; padding: 10px 0; border: 0; border-radius: 0; background: none; outline: none; font-size: var(--t-subhead); }
.ranking .search input:focus-visible { outline: none; }
.search input::-webkit-search-cancel-button { display: none; }
.clear-search { display: grid; place-items: center; flex: 0 0 44px; align-self: stretch; border: 0; background: none; color: var(--label-3); border-radius: 9px; }
.clear-search:hover { color: var(--label); background: rgb(255 255 255 / .04); }
.sort-control { position: relative; flex: 0 0 220px; min-width: 0; }
.sort-icon { position: absolute; inset-inline-start: 12px; inset-block-start: 50%; transform: translateY(-50%); z-index: 1; pointer-events: none; color: var(--label-3); }
.sort-control :deep(.trigger) { min-height: 44px; padding-inline-start: 36px; font-size: var(--t-footnote); }
.sort-control :deep(.selected) { font-weight: 400; }
.ranking .filters { gap: 7px; margin-block: 14px 18px; }
.ranking .filters button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 44px; padding: 7px 11px; border: 1px solid transparent; border-radius: 10px; color: var(--label-2); font-size: var(--t-footnote); font-weight: 400; transition: background .15s ease, border-color .15s ease, color .15s ease; }
.ranking .filters button:hover { background: rgb(255 255 255 / .035); color: var(--label); }
.ranking .filters button.active { background: var(--tint-fill); border-color: rgb(255 106 0 / .25); color: var(--tint-text); }
.filter-count { display: grid; place-items: center; min-width: 20px; min-height: 20px; padding-inline: 4px; border-radius: 6px; background: rgb(255 255 255 / .055); color: var(--label-3); font-size: var(--t-caption); }
.active .filter-count { background: rgb(255 106 0 / .13); color: var(--tint-text); }
.ranking .table-wrap { border: 1px solid var(--separator-soft); border-radius: 12px; margin-block-start: 0; scrollbar-width: thin; }
.ranking table { table-layout: auto; }
.ranking thead { background: rgb(255 255 255 / .025); }
.ranking th { padding: 13px 14px; color: var(--label-3); font-size: var(--t-footnote); font-weight: 400; }
.column-label { gap: 7px; }
.column-label svg { opacity: .8; flex-shrink: 0; }
.ranking td { padding: 15px 14px; border-block-start: 1px solid var(--separator-soft); font-size: var(--t-subhead); transition: background .15s ease; }
.ranking tbody tr { background: transparent; }
.ranking tbody tr:hover { background: rgb(255 255 255 / .025); }
.ranking tbody tr.leading-row { background: rgb(255 106 0 / .025); }
.ranking tbody tr.leading-row:hover { background: rgb(255 106 0 / .045); }
.product-table th:first-child { width: 52%; }
.product-identity { gap: 10px; }
.row-rank { min-width: 18px; flex-shrink: 0; color: var(--label-3); font-size: var(--t-caption); text-align: center; }
.row-rank.top-rank { color: var(--tint-text); }
.product-avatar { justify-content: center; flex: 0 0 36px; height: 36px; color: var(--label-3); background: rgb(255 255 255 / .035); border: 1px solid var(--separator-soft); border-radius: 10px; }
.leading-row .product-avatar { color: var(--tint-text); border-color: rgb(255 106 0 / .17); background: rgb(255 106 0 / .065); }
.product-copy { min-width: 0; }
.ranking .product-name { color: var(--label-2); font-size: var(--t-subhead); font-weight: 400; line-height: 1.8; overflow-wrap: anywhere; }
.leading-row .product-name { color: var(--label); }
.product-name:focus-visible { outline: 2px solid var(--tint); outline-offset: 3px; border-radius: 3px; }
.open-product { display: inline-block; margin-inline-start: 6px; color: var(--label-3); opacity: .35; vertical-align: middle; }
.product-name:hover .open-product, .product-name:focus-visible .open-product { opacity: 1; color: var(--tint-text); }
.product-code { gap: 3px; margin-block-start: 5px; color: var(--label-3); font-size: var(--t-caption); }
.views-metric { display: grid; gap: 8px; min-width: 65px; max-width: 90px; }
.metric-number { color: var(--label-2); font-size: var(--t-subhead); font-weight: 500; }
.view-track { display: block; width: 100%; height: 3px; overflow: hidden; background: rgb(255 255 255 / .07); border-radius: 3px; }
.view-track i { display: block; height: 100%; background: var(--tint); border-radius: inherit; opacity: .75; }
.metric-pill { display: inline-flex; justify-content: center; gap: 6px; min-width: 48px; min-height: 29px; padding-inline: 7px; border: 1px solid transparent; border-radius: 8px; color: var(--label-2); font-size: var(--t-subhead); font-weight: 500; }
.metric-pill svg { opacity: .65; flex-shrink: 0; }
.cart-metric.is-active { color: var(--tint-text); background: rgb(255 106 0 / .07); border-color: rgb(255 106 0 / .12); }
.purchase-metric.is-active { color: var(--ok); background: rgb(48 209 88 / .065); border-color: rgb(48 209 88 / .12); }
.orders-metric:not(.is-zero) { color: var(--label); background: rgb(255 255 255 / .035); border-color: var(--separator-soft); }
.is-zero { opacity: .45; }
.ranking td small { margin-block-start: 6px; font-size: var(--t-caption); color: var(--label-3); font-weight: 400; }
.purchase-source { display: flex; align-items: center; gap: 4px; }
.purchase-source svg { color: var(--ok); opacity: .75; }
.vendor-name { gap: 6px; color: var(--label-2); font-size: var(--t-footnote); }
.vendor-name svg { color: var(--label-3); flex-shrink: 0; }
.ranking .empty { display: grid; justify-items: center; gap: 12px; padding-block: 45px; font-size: var(--t-subhead); }
.empty-icon { display: grid; place-items: center; width: 58px; height: 58px; border-radius: 18px; background: rgb(255 255 255 / .03); border: 1px solid var(--separator-soft); color: var(--label-3); }
.ranking .pagination button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.ranking .footnote { display: flex; align-items: start; gap: 7px; margin-block-start: 16px; color: var(--label-3); font-size: var(--t-caption); line-height: 1.9; }
.footnote > svg { flex-shrink: 0; margin-block-start: 3px; }
.ranking button:focus-visible { outline: 2px solid var(--tint); outline-offset: 2px; }
@media (max-width: 900px) {
  .product-table th:first-child { width: 44%; }
  .ranking td, .ranking th { padding-inline: 10px; }
  .product-avatar { flex-basis: 31px; height: 31px; border-radius: 9px; }
  .product-identity { gap: 7px; }
}
@media (max-width: 640px) {
  .ranking { padding: 16px; }
  .ranking .section-header { gap: 10px; align-items: start; }
  .section-heading { align-items: start; gap: 9px; flex: 1 1 230px; }
  .section-icon { flex-basis: 36px; height: 36px; border-radius: 11px; }
  .section-heading h3 { font-size: var(--t-subhead); }
  .section-heading .hint { font-size: var(--t-caption); }
  .section-meta { flex-wrap: wrap; gap: 5px; }
  .section-meta .reset-filters { font-size: var(--t-caption); }
  .ranking .table-controls { margin-block-start: 16px; }
  .ranking .search { flex-basis: 100%; }
  .sort-control { flex-basis: 100%; }
  .ranking .filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-block: 12px 16px; }
  .ranking .filters button { padding-inline: 8px; gap: 5px; font-size: var(--t-caption); justify-content: start; }
  .filter-count { margin-inline-start: auto; }
  .ranking .table-wrap { overflow: visible; border: 0; border-radius: 0; }
  .ranking table, .ranking tbody { display: block; }
  .ranking thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .ranking tbody { display: grid; gap: 10px; }
  .ranking tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0; border: 1px solid var(--separator-soft); border-radius: 12px; overflow: hidden; }
  .ranking td { display: block; padding: 12px; min-width: 0; border-block-start: 0; font-size: var(--t-footnote); }
  .ranking .name-cell { grid-column: 1 / -1; border-block-end: 1px solid var(--separator-soft); padding-block: 14px; }
  .product-identity { gap: 8px; }
  .ranking .product-avatar { flex-basis: 34px; height: 34px; }
  .ranking .product-name { font-size: var(--t-footnote); }
  .ranking td[data-label]::before { content: attr(data-label); display: block; color: var(--label-3); font-size: var(--t-caption); margin-block-end: 7px; }
  .views-metric { min-width: 0; max-width: 100%; padding-block-start: 5px; }
  .metric-pill { min-height: 29px; font-size: var(--t-footnote); }
  .service-table td:last-child { grid-column: 1 / -1; border-block-start: 1px solid var(--separator-soft); }
  .vendor-name { white-space: normal; align-items: start; }
  .ranking .footnote { font-size: var(--t-caption); }
}
@media (prefers-reduced-motion: reduce) {
  .ranking .search, .ranking .filters button, .ranking td { transition: none; }
}
@media (prefers-contrast: more) {
  .ranking .table-wrap, .ranking tbody tr, .product-avatar, .metric-pill { border-color: var(--separator); }
  .is-zero { opacity: .8; }
  .ranking .product-name { color: var(--label); }
}
</style>
