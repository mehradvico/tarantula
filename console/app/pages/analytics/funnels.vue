<template>
  <div class="behavior-page">
    <header class="intro"><div><h2>{{ $t("قیف رفتار") }}</h2><p class="sub">{{ $t("ببینید چند نشست، مراحل انتخابی را به‌ترتیب طی می‌کنند و ریزش کجاست.") }}</p></div><AnalyticsPeriod v-model="days" /></header>
    <form class="card" @submit.prevent="run">
      <div class="section-head"><h3><Filter :size="17" aria-hidden="true" />{{ $t("مراحل قیف") }}</h3><span class="badge">{{ $t(nf.format(steps.length)) }} {{ $t("مرحله") }}</span></div>
      <ol class="steps"><li v-for="(step, index) in steps" :key="step.id">
        <span class="index tabular">{{ $t(nf.format(index + 1)) }}</span>
        <SearchableSelect v-model="step.name" :options="options" :label="$t(`رویداد مرحلهٔ ${nf.format(index + 1)}`)" />
        <button type="button" class="icon-button" :disabled="index === 0" :aria-label="$t(`جابجایی مرحلهٔ ${nf.format(index + 1)} به بالا`)" @click="move(index, -1)"><ArrowUp :size="14" aria-hidden="true" /></button>
        <button type="button" class="icon-button" :disabled="index === steps.length - 1" :aria-label="$t(`جابجایی مرحلهٔ ${nf.format(index + 1)} به پایین`)" @click="move(index, 1)"><ArrowDown :size="14" aria-hidden="true" /></button>
        <button type="button" class="icon-button" :disabled="steps.length <= 2" :aria-label="$t(`حذف مرحلهٔ ${nf.format(index + 1)}`)" @click="steps.splice(index, 1)"><X :size="15" aria-hidden="true" /></button>
      </li></ol>
      <div class="actions"><button type="button" class="secondary" :disabled="steps.length >= 6" @click="steps.push({ id: ++sequence, name: 'pastil.flow_done' })"><Plus :size="14" aria-hidden="true" />{{ $t("افزودن مرحله") }}</button>
        <label class="window">{{ $t("مهلت از اولین مرحله") }}<input v-model.number="windowMinutes" type="number" min="1" max="1440" required /><span>{{ $t("دقیقه") }}</span></label>
        <button class="primary" type="submit" :disabled="loading || !valid"><Play :size="14" aria-hidden="true" />{{ $t("محاسبهٔ قیف") }}</button>
      </div>
      <p class="hint">{{ $t("مراحل باید در یک نشست و به‌ترتیب زمانی رخ دهند؛ بین آن‌ها می‌تواند رویداد دیگری باشد. هر نشست یک بار شمرده می‌شود.") }}</p>
    </form>
    <p v-if="loading" class="status" role="status">{{ $t("در حال محاسبهٔ قیف…") }}</p><p v-if="error" class="card error" role="alert">{{ $t(error) }}</p>
    <template v-if="report">
      <div class="kpis"><article class="card kpi"><span>{{ $t("شروع قیف") }}</span><strong class="tabular">{{ $t(nf.format(report.startedSessions)) }}</strong></article><article class="card kpi"><span>{{ $t("تکمیل همهٔ مراحل") }}</span><strong class="tabular">{{ $t(nf.format(report.completedSessions)) }}</strong></article><article class="card kpi"><span>{{ $t("نرخ تکمیل") }}</span><strong class="tabular">{{ $t(report.startedSessions ? pf.format(report.completedSessions / report.startedSessions) : '—') }}</strong></article></div>
      <section class="card"><h3>{{ $t("عبور و ریزش مرحله‌ها") }}</h3>
        <div v-for="(step, index) in report.steps" :key="index" class="funnel-step"><div class="step-head"><span :title="step.eventName">{{ $t(nf.format(index + 1)) }}. {{ eventName(step.eventName) }}</span><span class="tabular">{{ $t(nf.format(step.sessions)) }} {{ $t("نشست ·") }} {{ $t(pf.format(step.rateFromStart)) }}</span></div><div class="track"><div :style="{ width: `${step.rateFromStart * 100}%` }" /></div><p v-if="index" class="hint">{{ $t(nf.format(step.dropOff)) }} {{ $t("نشست از مرحلهٔ قبل ریزش کرده‌اند.") }}</p></div>
        <p v-if="!report.startedSessions" class="empty">{{ $t("هیچ نشستی با رویداد مرحلهٔ اول در این بازه وجود ندارد.") }}</p>
        <p class="hint">{{ $t("قیف بر پایهٔ رویداد مرورگر است؛ «شروع پرداخت» خرید قطعی نیست. رویدادهای دارای زمان دقیقاً یکسان، ترتیب قابل اثباتی ندارند و مرحلهٔ بعد محسوب نمی‌شوند.") }}</p>
      </section>
    </template>
  </div>
</template>
<script setup lang="ts">
import { ArrowDown, ArrowUp, Filter, Play, Plus, X } from 'lucide-vue-next'
import '~/assets/css/behavior.css'
const localeUi = useLocale()
const { eventName } = useEventDisplay()

interface Funnel { windowMinutes: number; startedSessions: number; completedSessions: number; steps: { eventName: string; sessions: number; dropOff: number; rateFromStart: number }[] }
definePageMeta({ title: 'قیف رفتار' })
const nf = localeUi.numberFormatter(), pf = localeUi.numberFormatter({ style: 'percent', maximumFractionDigits: 1 })
const days = ref(7), windowMinutes = ref(60)
let sequence = 3
const steps = ref([{ id: 1, name: 'view_item' }, { id: 2, name: 'add_to_cart' }, { id: 3, name: 'begin_checkout' }])
const { options } = useEventOptions(days)
const { report, loading, error, load, clear } = useBehaviorReport<Funnel>('funnel')
const valid = computed(() => Number.isInteger(windowMinutes.value) && windowMinutes.value >= 1 && windowMinutes.value <= 1440 && steps.value.every(step => step.name))
function move(index: number, direction: number) { const other = index + direction; if (other < 0 || other >= steps.value.length) return; const [step] = steps.value.splice(index, 1); steps.value.splice(other, 0, step!) }
function run() { if (valid.value) void load({ days: days.value, events: steps.value.map(step => step.name), windowMinutes: windowMinutes.value }) }
watch([steps, windowMinutes], clear, { deep: true }); watch(days, run); onMounted(run)
</script>
<style scoped>
.steps { list-style: none; padding: 0; margin: 18px 0; display: grid; gap: 12px; }.steps li { display: flex; align-items: center; gap: 8px; }.steps .searchable-select { flex: 1; min-width: 0; }
.index { width: 28px; height: 28px; border-radius: 9px; display: grid; place-items: center; background: var(--tint-fill); color: var(--tint-text); font-size: 12px; }
.icon-button { flex-shrink: 0; width: 32px; height: 34px; display: grid; place-items: center; border: 1px solid var(--separator-soft); border-radius: 9px; color: var(--label-2); background: transparent; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }.window { display: flex; align-items: center; gap: 8px; color: var(--label-2); font-size: 12px; margin-inline-start: auto; }.window input { width: 80px; }
.funnel-step { margin-top: 22px; }.step-head { display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; font-size: 12px; }.step-head span:last-child { color: var(--label-2); }
.track { height: 22px; border-radius: 7px; background: var(--surface-2); margin-top: 10px; overflow: hidden; }.track div { height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--tint-fill-strong), var(--tint)); }
@media (max-width: 600px) { .window { margin-inline-start: 0; flex-wrap: wrap; }.steps li { gap: 5px; }.index { width: 23px; }.icon-button { width: 27px; } }
</style>
