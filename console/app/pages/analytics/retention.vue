<template>
  <div class="behavior-page">
    <header class="intro"><div><h2>{{ $t("گروه ورود و بازگشت") }}</h2><p class="sub">{{ $t("بازدیدکنندگان هر روز، در روزهای بعد چقدر به پاستیل برمی‌گردند؟") }}</p></div><AnalyticsPeriod v-model="days" /></header>
    <p v-if="loading" class="card status" role="status">{{ $t("در حال محاسبهٔ بازگشت…") }}</p>
    <div v-if="error" class="card"><p class="error" role="alert">{{ $t(error) }}</p><button type="button" class="secondary" @click="run">{{ $t("تلاش دوباره") }}</button></div>
    <template v-if="report">
      <div class="kpis"><article class="card kpi"><span>{{ $t("بازدیدکنندهٔ تازه مشاهده‌شده") }}</span><strong class="tabular">{{ $t(nf.format(totalVisitors)) }}</strong></article><article class="card kpi"><span>{{ $t("بازگشت در روز بعد") }}</span><strong class="tabular">{{ $t(nextDay.eligible ? pf.format(nextDay.returning / nextDay.eligible) : '—') }}</strong></article><article class="card kpi"><span>{{ $t("روزهای دارای ورودی تازه") }}</span><strong class="tabular">{{ $t(nf.format(report.cohorts.length)) }}</strong></article></div>
      <section class="card"><div class="section-head"><h3><CalendarDays :size="17" aria-hidden="true" />{{ $t("بازگشت به تفکیک روز اولین مشاهده") }}</h3><button type="button" class="secondary" @click="run"><RefreshCw :size="14" aria-hidden="true" />{{ $t("دریافت دوباره") }}</button></div>
        <p class="hint">{{ $t("هر ردیف یک گروه ورود است. مثلاً «روز ۷» یعنی فعالیت دقیقاً هفت روز پس از اولین مشاهده؛ درصدها از جمعیت همان ردیف حساب می‌شوند.") }}</p>
        <p v-if="!report.cohorts.length" class="empty">{{ $t("در این بازه بازدیدکنندهٔ تازه‌ای در داده‌های موجود دیده نشده است.") }}</p>
        <div v-else class="table-wrap"><table class="retention-table"><thead><tr><th>{{ $t("اولین مشاهده") }}</th><th>{{ $t("بازدیدکننده") }}</th><th v-for="offset in report.offsets" :key="offset">{{ $t('روز {0}', [nf.format(offset)]) }}</th></tr></thead><tbody>
          <tr v-for="cohort in report.cohorts" :key="cohort.day"><th scope="row">{{ $t(dateLabel(cohort.day)) }}</th><td class="tabular">{{ $t(nf.format(cohort.visitors)) }}</td><td v-for="cell in cohort.cells" :key="cell.offset" class="cell tabular" :style="{ '--heat': cell.rate === null ? 0 : .06 + cell.rate * .48 }" :title="$t(cell.rate === null ? 'روز هدف هنوز کامل نشده است' : `${nf.format(cell.returningVisitors)} از ${nf.format(cell.eligibleVisitors)} بازدیدکننده`)"><span>{{ $t(cell.rate === null ? '—' : pf.format(cell.rate)) }}</span><small v-if="cell.rate !== null">{{ $t(nf.format(cell.returningVisitors)) }} {{ $t("نفر") }}</small></td></tr>
        </tbody></table></div>
        <div class="legend"><span>{{ $t("بازگشت کمتر") }}</span><i /><span>{{ $t("بیشتر") }}</span><span class="pending">{{ $t("— روز هدف هنوز کامل نشده") }}</span></div>
        <p class="hint">{{ $t("زمان تهران است. روز ورود و روز هدف بر اساس تاریخ محلی هستند؛ روز جاریِ هدف تا پایان روز وارد محاسبهٔ بازگشت نمی‌شود. «اولین مشاهده» از داده‌های نگهداری‌شده می‌آید، نه تاریخ ثبت‌نام یا اولین مراجعهٔ قطعی کاربر.") }}</p>
        <p class="hint">{{ $t("معیار، فعالیت ثبت‌شده به‌جز رویدادهای حفظ اتصال است. تغییر مرورگر، پاک‌کردن شناسه یا انتخاب رضایت می‌تواند یک شخص را به چند بازدیدکننده تبدیل کند.") }}</p>
      </section>
    </template>
  </div>
</template>
<script setup lang="ts">
import { CalendarDays, RefreshCw } from 'lucide-vue-next'
import '~/assets/css/behavior.css'
const localeUi = useLocale()

interface Cell { offset: number; eligibleVisitors: number; returningVisitors: number; rate: number | null }
interface Retention { offsets: number[]; cohorts: { day: string; visitors: number; cells: Cell[] }[] }
definePageMeta({ title: 'گروه ورود و بازگشت' })
const days = ref(7), nf = localeUi.numberFormatter(), pf = localeUi.numberFormatter({ style: 'percent', maximumFractionDigits: 1 })
const { report, loading, error, load } = useBehaviorReport<Retention>('retention')
const totalVisitors = computed(() => report.value?.cohorts.reduce((sum, cohort) => sum + cohort.visitors, 0) ?? 0)
const nextDay = computed(() => (report.value?.cohorts ?? []).reduce((sum, cohort) => { const day = cohort.cells.find(cell => cell.offset === 1); return { eligible: sum.eligible + (day?.eligibleVisitors ?? 0), returning: sum.returning + (day?.returningVisitors ?? 0) } }, { eligible: 0, returning: 0 }))
const dateLabel = (day: string) => localeUi.formatDate(new Date(`${day}T12:00:00+03:30`), { month: 'short', day: 'numeric', timeZone: 'Asia/Tehran' })
function run() { void load({ days: days.value }) }
watch(days, run); onMounted(run)
</script>
<style scoped>
.retention-table { min-width: 700px; border-collapse: separate; border-spacing: 5px; }.retention-table td, .retention-table th { border: 0; text-align: center; white-space: nowrap; }.retention-table th:first-child { text-align: start; }
.cell { border-radius: 8px; background: rgb(255 106 0 / var(--heat)); font-size: 12px; }.cell small { display: block; color: var(--label-2); font-size: 10px; margin-top: 4px; }
.legend { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 15px; color: var(--label-3); font-size: 10px; }.legend i { display: block; width: 75px; height: 9px; background: linear-gradient(to left, rgb(255 106 0 / .08), rgb(255 106 0 / .65)); border-radius: 3px; }.pending { margin-inline-start: auto; }
</style>
