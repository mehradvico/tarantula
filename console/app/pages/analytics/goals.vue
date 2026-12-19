<template>
  <div class="page">
    <header class="intro">
      <div>
        <h2 class="large-title">{{ $t("هدف‌های تبدیل") }}</h2>
        <p class="sub">{{ $t("تبدیل را بر اساس وقوع یک رویداد در نشست بسنجید") }}</p>
      </div>
      <div class="controls">
        <label class="goal-control"><span>{{ $t("رویداد هدف") }}</span>
          <SearchableSelect v-model="goal" :label="$t(&quot;رویداد هدف&quot;)" :options="goalOptions"
            :search-placeholder="$t(&quot;جست‌وجوی رویداد…&quot;)" :empty-text="$t(&quot;رویدادی پیدا نشد.&quot;)" />
        </label>
        <div class="period" :aria-label="$t(&quot;بازه زمانی&quot;)">
          <button v-for="option in [7, 30]" :key="option" type="button"
            :class="{ active: days === option }" :aria-pressed="days === option"
            @click="days = option">{{ $t('{0} روز', [nf.format(option)]) }}</button>
        </div>
      </div>
    </header>

    <div v-if="state === 'loading' && !report" class="card message" role="status">{{ $t("در حال دریافت گزارش…") }}</div>
    <div v-else-if="state === 'error' && !report" class="card message" role="alert">
      <span>{{ $t(errorMessage) }}</span><button type="button" @click="load">{{ $t("تلاش دوباره") }}</button>
    </div>

    <template v-if="report">
      <section v-if="goal === 'purchase' || goal === 'booking_paid'" class="card confirmed-goal" aria-labelledby="confirmed-heading">
        <h3 id="confirmed-heading" class="card-title">{{ $t('تبدیل قطعی سرور') }}</h3>
        <strong class="value tabular">{{ report.serverConfirmed?.count == null ? $t('نامشخص') : nf.format(report.serverConfirmed.count) }}</strong>
        <p class="hint">{{ $t('فقط پرداخت موفق و اعمال‌شده؛ تلاش مجدد یک خرید تازه نیست. شمارش رویدادهای مرورگر در کارت‌های پایین مستقل است و اثبات خرید محسوب نمی‌شود.') }}</p>
        <p v-if="report.serverConfirmed?.available" class="hint">{{ report.serverConfirmed.from }} — {{ report.serverConfirmed.to }} · Asia/Tehran</p>
        <p v-else class="hint">{{ $t('منبع مالی در دسترس نیست؛ اتصال نمای فقط‌خواندنی مارکتینگ باید آماده شود.') }}</p>
        <NuxtLink to="/marketing">{{ $t('مشاهده درآمد، انتساب و سلامت داده') }}</NuxtLink>
      </section>
      <div class="kpis">
        <div class="card kpi"><span class="label">{{ $t("همهٔ نشست‌ها") }}</span><strong class="value tabular">{{ $t(nf.format(report.sessions)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("وقوع رویداد در مرورگر") }}</span><strong class="value tabular">{{ $t(nf.format(report.conversions)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("نشست‌های تبدیل‌شده") }}</span><strong class="value tabular">{{ $t(nf.format(report.convertingSessions)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("نرخ تبدیل") }}</span><strong class="value tabular">{{ $t(pf.format(report.conversionRate)) }}</strong></div>
      </div>

      <section class="card" aria-labelledby="trend-heading">
        <h3 id="trend-heading" class="card-title">{{ $t("وقوع روزانهٔ هدف") }}</h3>
        <p class="hint">{{ $t("هر روز بر اساس زمان تهران؛ یک نشست ممکن است چند بار هدف را انجام دهد.") }}</p>
        <div v-if="report.conversions" class="chart" role="img" :aria-label="$t(`روند روزانهٔ ${selectedLabel}`)">
          <div v-for="(item, index) in report.daily" :key="item.day" class="chart-col"
            :title="$t(`${dayLabel(item.day)}: ${nf.format(item.conversions)}`)">
            <span class="chart-value tabular">{{ $t(item.conversions ? nf.format(item.conversions) : '') }}</span>
            <div class="bar-track"><i :style="{ height: `${item.conversions ? Math.max(4, item.conversions / chartMax * 100) : 0}%` }" /></div>
            <span class="day-label">{{ $t(days === 7 || index % 5 === 0 || index === report.daily.length - 1 ? dayLabel(item.day) : '') }}</span>
          </div>
        </div>
        <p v-else class="empty">{{ $t("این هدف در بازهٔ انتخابی رخ نداده است.") }}</p>
      </section>
      <p class="footnote">{{ $t("نرخ تبدیل = نشست‌هایی که دست‌کم یک بار این رویداد را داشته‌اند ÷ همهٔ نشست‌های بازه.") }}</p>
    </template>

    <section class="card definitions" aria-labelledby="definitions-heading">
      <h3 id="definitions-heading" class="card-title">{{ $t("تعریف هدف‌های پروژه") }}</h3>
      <p class="hint">{{ $t("این هدف‌ها برای همهٔ مدیران پروژه ذخیره می‌شوند. نام رویداد باید دقیقاً با رخداد ارسالی یکسان باشد.") }}</p>
      <form class="goal-form" @submit.prevent="saveGoal">
        <label><span>{{ $t("نام هدف") }}</span><input v-model="newGoalName" maxlength="60" :placeholder="$t(&quot;مثلاً تکمیل خرید&quot;)" required /></label>
        <label><span>{{ $t("نام رویداد") }}</span><input v-model="newGoalEvent" maxlength="64" :placeholder="$t(&quot;مثلاً purchase&quot;)" dir="ltr" required /></label>
        <button type="submit" :disabled="saving">{{ $t(saving ? 'در حال ذخیره…' : 'افزودن هدف') }}</button>
      </form>
      <p v-if="goalError" class="form-error" role="alert">{{ $t(goalError) }}</p>
      <p v-if="!savedGoals.length" class="empty">{{ $t("هنوز هدفی برای پروژه ذخیره نشده است.") }}</p>
      <ul v-else class="saved-goals">
        <li v-for="item in savedGoals" :key="item.id">
          <button type="button" class="saved-name" @click="goal = item.eventName">{{ item.name }} <small dir="ltr">{{ $t(item.eventName) }}</small></button>
          <button type="button" class="delete" :aria-label="$t(`حذف ${item.name}`)" @click="removeGoal(item)">{{ $t("حذف") }}</button>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { STANDARD_EVENT_NAMES } from '../../../shared/presentation/events'
const localeUi = useLocale()
const { eventName, eventOptions } = useEventDisplay()

interface GoalDay { day: string; conversions: number; convertingSessions: number }
interface GoalReport {
  days: number
  eventName: string
  sessions: number
  conversions: number
  convertingSessions: number
  conversionRate: number
  daily: GoalDay[]
  serverConfirmed?: {available:boolean;count:number|null;truncated:boolean;from:string;to:string;timeZone:string}
}
interface EventReport { eventTypes: { name: string; count: number }[] }
interface GoalDefinition { id: string; name: string; eventName: string; createdAt: string }

definePageMeta({ title: 'هدف‌های تبدیل' })
const nf = localeUi.numberFormatter()
const pf = localeUi.numberFormatter({ style: 'percent', maximumFractionDigits: 1 })
const dateFormat = localeUi.dateFormatter({ month: 'short', day: 'numeric', timeZone: 'Asia/Tehran' })
const days = ref(7)
const goal = ref('pastil.flow_done')
const eventNames = ref<string[]>([])
const savedGoals = ref<GoalDefinition[]>([])
const newGoalName = ref('')
const newGoalEvent = ref('')
const saving = ref(false)
const goalError = ref('')
const report = ref<GoalReport | null>(null)
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('گزارش در دسترس نیست.')
let requestId = 0

const goalOptions = computed(() => eventOptions([...new Set([...savedGoals.value.map(item => item.eventName), ...STANDARD_EVENT_NAMES, ...eventNames.value])]
  .filter(name => name !== '$heartbeat')
  .map(value => ({ value, label: savedGoals.value.find(item => item.eventName === value)?.name }))))
const selectedLabel = computed(() => eventName(goal.value, savedGoals.value.find(item => item.eventName === goal.value)?.name))
const chartMax = computed(() => Math.max(1, ...(report.value?.daily.map(item => item.conversions) ?? [1])))
const dayLabel = (day: string) => dateFormat.format(new Date(`${day}T12:00:00Z`))

async function loadOptions() {
  try {
    const data = await $fetch<EventReport>('/api/analytics/events', { query: { days: days.value } })
    eventNames.value = data.eventTypes.map(item => item.name)
  } catch { /* The goal report remains usable with the standard event names. */ }
}

async function loadGoals() {
  try {
    const data = await $fetch<{ goals: GoalDefinition[] }>('/api/goals')
    savedGoals.value = data.goals
    if (data.goals.length) goal.value = data.goals[0]!.eventName
  } catch { goalError.value = 'دریافت هدف‌های ذخیره‌شده انجام نشد.' }
}

async function saveGoal() {
  saving.value = true
  goalError.value = ''
  try {
    const created = await $fetch<GoalDefinition>('/api/goals', {
      method: 'POST', body: { name: newGoalName.value.trim(), eventName: newGoalEvent.value.trim() },
    })
    savedGoals.value = [...savedGoals.value, created]
    goal.value = created.eventName
    newGoalName.value = ''
    newGoalEvent.value = ''
  } catch (error) {
    const err = error as { statusCode?: number }
    goalError.value = err.statusCode === 409 ? 'این رویداد قبلاً به‌عنوان هدف ثبت شده یا سقف هدف‌ها پر شده است.' : 'ذخیرهٔ هدف انجام نشد.'
  } finally { saving.value = false }
}

async function removeGoal(item: GoalDefinition) {
  if (!window.confirm(localeUi.t('هدف «{0}» حذف شود؟', [item.name]))) return
  goalError.value = ''
  try {
    await $fetch(`/api/goals/${item.id}`, { method: 'DELETE' })
    savedGoals.value = savedGoals.value.filter(goal => goal.id !== item.id)
    if (goal.value === item.eventName) goal.value = savedGoals.value[0]?.eventName ?? 'pastil.flow_done'
  } catch { goalError.value = 'حذف هدف انجام نشد.' }
}

async function load() {
  const id = ++requestId
  state.value = 'loading'
  report.value = null
  try {
    const data = await $fetch<GoalReport>('/api/analytics/goals', { query: { days: days.value, goal: goal.value } })
    if (id !== requestId) return
    report.value = data
    state.value = 'ready'
  } catch (error) {
    if (id !== requestId) return
    const err = error as { statusCode?: number; statusMessage?: string; data?: { statusMessage?: string } }
    if (err.statusCode === 401) { await navigateTo('/login'); return }
    errorMessage.value = err.data?.statusMessage === 'analytics_api_not_loaded' || err.statusMessage === 'analytics_api_not_loaded'
      ? 'نسخهٔ در حال اجرای API هنوز گزارش هدف‌ها را ندارد.'
      : 'گزارش در دسترس نیست.'
    state.value = 'error'
  }
}

watch([days, goal], () => { void load() })
watch(days, () => { void loadOptions() })
onMounted(() => { void loadGoals(); void loadOptions(); void load() })
</script>

<style scoped>
.page { max-width: 1180px; margin-inline: auto; display: grid; gap: 16px; }
.intro, .controls { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.intro { margin-bottom: 4px; }
.large-title { font-size: var(--t-large-title); font-weight: 600; line-height: 1.2; }
.sub { margin-top: 4px; color: var(--label-2); font-size: var(--t-callout); }
.goal-control { display: flex; align-items: center; gap: 8px; color: var(--label-2); font-size: var(--t-subhead); }
.period { display: flex; padding: 3px; border: 1px solid var(--separator-soft); border-radius: 10px; }
.period button { border: 0; border-radius: 7px; background: none; color: var(--label-2); padding: 6px 11px; font: inherit; font-size: var(--t-subhead); cursor: pointer; }
.period button.active { background: var(--tint); color: var(--on-tint); }
.card { padding: 20px; }
.confirmed-goal { display: grid; gap: 12px; }
.confirmed-goal a { color: var(--tint-text); min-height: 44px; display: inline-flex; align-items: center; width: fit-content; }
.card-title { font-size: var(--t-headline); font-weight: 600; }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.kpi { display: grid; gap: 8px; }
.label { color: var(--label-2); font-size: var(--t-subhead); }
.value { color: var(--tint); font-size: 1.75rem; font-weight: 600; line-height: 1.1; }
.hint, .footnote, .empty { color: var(--label-3); font-size: var(--t-footnote); }
.hint { margin-top: 5px; }
.chart { display: flex; gap: 4px; height: 200px; margin-top: 20px; }
.chart-col { min-width: 0; flex: 1; display: flex; align-items: center; flex-direction: column; gap: 5px; }
.chart-value { min-height: 16px; color: var(--label-3); font-size: var(--t-caption); }
.bar-track { flex: 1; width: 100%; display: flex; align-items: flex-end; }
.bar-track i { width: 100%; min-width: 2px; border-radius: 3px 3px 0 0; background: var(--tint); }
.day-label { height: 18px; color: var(--label-3); font-size: var(--t-caption); white-space: nowrap; }
.empty { padding: 28px 0; text-align: center; }
.message { display: flex; justify-content: space-between; align-items: center; gap: 12px; color: var(--label-2); font-size: var(--t-callout); }
.message button { border: 0; background: none; color: var(--tint); font: inherit; cursor: pointer; }
.goal-form { display: flex; align-items: end; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
.goal-form label { display: grid; gap: 5px; flex: 1 1 180px; color: var(--label-2); font-size: var(--t-footnote); }
.goal-form input { min-height: 40px; min-width: 0; border: 1px solid var(--separator-soft); border-radius: 8px; background: var(--surface-2); color: var(--label); padding: 8px 10px; font: inherit; font-size: var(--t-subhead); }
.goal-form input:focus { outline: 2px solid var(--tint); outline-offset: 1px; }
.goal-form > button { min-height: 40px; border: 0; border-radius: 8px; background: var(--tint); color: var(--on-tint); padding: 8px 14px; font: inherit; font-size: var(--t-subhead); cursor: pointer; }
.goal-form > button:disabled { opacity: .6; cursor: default; }
.form-error { margin-top: 8px; color: var(--bad); font-size: var(--t-footnote); }
.saved-goals { list-style: none; margin: 16px 0 0; padding: 0; }
.saved-goals li { display: flex; justify-content: space-between; align-items: center; gap: 10px; border-top: 1px solid var(--separator-soft); padding: 8px 0; }
.saved-name, .delete { border: 0; background: none; color: var(--label); font: inherit; font-size: var(--t-subhead); cursor: pointer; }
.saved-name { text-align: start; }
.saved-name small { color: var(--label-3); margin-inline-start: 7px; font-size: var(--t-caption); }
.delete { color: var(--bad); }
@media (max-width: 900px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .card { padding: 16px; } .controls { width: 100%; } .chart { gap: 2px; } .chart-value { display: none; } .day-label { font-size: 10px; } }
</style>
