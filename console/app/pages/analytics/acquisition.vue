<template>
  <div class="page">
    <header class="intro">
      <div>
        <h2 class="large-title">{{ $t("منابع جذب") }}</h2>
        <p class="sub">{{ $t("نشست‌ها بر اساس UTM و منبع ورودی") }}</p>
      </div>
      <div class="period" :aria-label="$t(&quot;بازه زمانی&quot;)">
        <button v-for="option in [7, 30]" :key="option" type="button"
          :class="{ active: days === option }" :aria-pressed="days === option"
          @click="days = option">{{ $t('{0} روز', [nf.format(option)]) }}</button>
      </div>
    </header>

    <div v-if="state === 'loading' && !report" class="card message" role="status">{{ $t("در حال دریافت گزارش…") }}</div>
    <div v-else-if="state === 'error' && !report" class="card message" role="alert">
      <span>{{ $t(errorMessage) }}</span>
      <button type="button" @click="load">{{ $t("تلاش دوباره") }}</button>
    </div>

    <template v-if="report">
      <div class="kpis" :aria-busy="state === 'loading'">
        <div class="card kpi"><span class="label">{{ $t("همهٔ نشست‌ها") }}</span><strong class="value tabular">{{ $t(nf.format(report.sessions)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("کمپین") }}</span><strong class="value tabular">{{ $t(nf.format(report.campaignSessions)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("ارجاع") }}</span><strong class="value tabular">{{ $t(nf.format(report.referralSessions)) }}</strong></div>
        <div class="card kpi"><span class="label">{{ $t("مستقیم") }}</span><strong class="value tabular">{{ $t(nf.format(report.directSessions)) }}</strong></div>
      </div>

      <section class="card channels" aria-labelledby="channels-heading">
        <div class="section-head">
          <div>
            <h3 id="channels-heading" class="card-title">{{ $t("منابع نشست‌ها") }}</h3>
            <p class="hint">{{ $t("هر نشست به اولین بازدید صفحه در این بازه نسبت داده می‌شود.") }}</p>
          </div>
          <label class="search-box">
            <span class="sr-only">{{ $t("جست‌وجوی منبع یا کمپین") }}</span>
            <Search :size="15" aria-hidden="true" />
            <input v-model="search" type="search" :placeholder="$t(&quot;جست‌وجوی منبع یا کمپین…&quot;)" />
          </label>
        </div>

        <p v-if="!report.channels.length" class="empty">{{ $t("برای این بازه بازدید صفحه‌ای ثبت نشده است.") }}</p>
        <p v-else-if="!visibleChannels.length" class="empty">{{ $t("منبعی با این عبارت پیدا نشد.") }}</p>
        <div v-else class="table-wrap">
          <table>
            <thead><tr><th scope="col">{{ $t("منبع") }}</th><th scope="col">{{ $t("رسانه") }}</th><th scope="col">{{ $t("کمپین") }}</th><th scope="col">{{ $t("نشست") }}</th><th scope="col">{{ $t("بازدیدکننده") }}</th></tr></thead>
            <tbody>
              <tr v-for="channel in visibleChannels" :key="`${channel.kind}:${channel.source}:${channel.medium}:${channel.campaign}`">
                <td><span class="source" :title="channel.source">{{ $t(sourceLabel(channel.source)) }}</span><span class="kind">{{ $t(kindLabels[channel.kind] ?? channel.kind) }}</span></td>
                <td>{{ $t(mediumLabel(channel.medium)) }}</td>
                <td>{{ $t(campaignLabel(channel.campaign)) }}</td>
                <td class="number tabular">{{ $t(nf.format(channel.sessions)) }}</td>
                <td class="number tabular">{{ $t(nf.format(channel.users)) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="filteredChannels.length > visibleChannels.length" class="hint more">{{ $t(nf.format(visibleChannels.length)) }} {{ $t("منبع نخست نمایش داده می‌شود.") }}</p>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import {systemValueName} from '../../../shared/presentation/values'
import { Search } from 'lucide-vue-next'
const localeUi = useLocale()


interface Channel { source: string; medium: string; campaign: string; kind: string; sessions: number; users: number }
interface Report {
  days: number
  sessions: number
  campaignSessions: number
  referralSessions: number
  directSessions: number
  channels: Channel[]
}

definePageMeta({ title: 'منابع جذب' })

const nf = localeUi.numberFormatter()
const days = ref(7)
const search = ref('')
const state = ref<'loading' | 'ready' | 'error'>('loading')
const errorMessage = ref('گزارش در دسترس نیست.')
const report = ref<Report | null>(null)
let requestId = 0

const kindLabels: Record<string, string> = { campaign: 'کمپین', referral: 'ارجاع', direct: 'مستقیم' }
const sourceLabel = (value: string) => systemValueName(value,localeUi.language.value)
const mediumLabel = (value: string) => systemValueName(value,localeUi.language.value)
const campaignLabel = (value: string) => value === '(not set)' ? 'بدون کمپین' : value
const normalize = (value: string) => value.normalize('NFKC').replace(/ي/g, 'ی').replace(/ك/g, 'ک').toLocaleLowerCase('fa').trim()
const filteredChannels = computed(() => {
  const term = normalize(search.value)
  return term ? report.value?.channels.filter(item => normalize(`${item.source} ${item.medium} ${item.campaign} ${sourceLabel(item.source)} ${mediumLabel(item.medium)} ${campaignLabel(item.campaign)}`).includes(term)) ?? [] : report.value?.channels ?? []
})
const visibleChannels = computed(() => filteredChannels.value.slice(0, 50))

async function load() {
  const id = ++requestId
  state.value = 'loading'
  report.value = null
  try {
    const data = await $fetch<Report>('/api/analytics/acquisition', { query: { days: days.value } })
    if (id !== requestId) return
    report.value = data
    state.value = 'ready'
  } catch (error) {
    if (id !== requestId) return
    const err = error as { statusCode?: number; statusMessage?: string; data?: { statusMessage?: string } }
    if (err.statusCode === 401) { await navigateTo('/login'); return }
    errorMessage.value = err.data?.statusMessage === 'analytics_api_not_loaded' || err.statusMessage === 'analytics_api_not_loaded'
      ? 'نسخهٔ در حال اجرای API هنوز گزارش منابع جذب را ندارد.'
      : 'گزارش در دسترس نیست.'
    state.value = 'error'
  }
}

watch(days, () => { search.value = ''; void load() })
onMounted(load)
</script>

<style scoped>
.page { max-width: 1180px; margin-inline: auto; display: grid; gap: 16px; }
.intro, .section-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.intro { margin-bottom: 4px; }
.large-title { font-size: var(--t-large-title); font-weight: 600; line-height: 1.2; }
.sub { margin-top: 4px; color: var(--label-2); font-size: var(--t-callout); }
.period { display: flex; padding: 3px; border: 1px solid var(--separator-soft); border-radius: 10px; }
.period button { border: 0; border-radius: 7px; background: none; color: var(--label-2); padding: 6px 11px; font: inherit; font-size: var(--t-subhead); cursor: pointer; }
.period button.active { background: var(--tint); color: var(--on-tint); }
.card { padding: 20px; }
.card-title { font-size: var(--t-headline); font-weight: 600; }
.kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
.kpi { display: grid; gap: 8px; }
.label { color: var(--label-2); font-size: var(--t-subhead); }
.value { color: var(--tint); font-size: 1.75rem; font-weight: 600; line-height: 1.1; }
.hint, .empty { color: var(--label-3); font-size: var(--t-footnote); }
.hint { margin-top: 4px; }
.search-box { min-width: min(250px, 100%); min-height: 38px; display: flex; align-items: center; gap: 8px; padding: 0 10px; border: 1px solid var(--separator-soft); border-radius: 9px; background: var(--surface-1); color: var(--label-3); }
.search-box:focus-within { border-color: var(--tint); }
.search-box input { width: 100%; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--label); font: inherit; font-size: var(--t-subhead); }
.search-box input::placeholder { color: var(--label-3); }
.empty { padding: 36px 0; text-align: center; }
.table-wrap { overflow-x: auto; margin-top: 15px; }
table { width: 100%; border-collapse: collapse; font-size: var(--t-callout); }
th { padding: 8px 10px; color: var(--label-3); font-size: var(--t-footnote); font-weight: 600; text-align: start; white-space: nowrap; }
td { padding: 12px 10px; border-top: 1px solid var(--separator-soft); max-width: 280px; overflow-wrap: anywhere; }
.source { color: var(--label); }
.kind { display: block; margin-top: 2px; color: var(--label-3); font-size: var(--t-caption); }
.number { color: var(--tint-text); font-weight: 600; white-space: nowrap; }
.more { margin-top: 12px; }
.message { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: var(--label-2); font-size: var(--t-callout); }
.message button { border: 0; background: none; color: var(--tint); font: inherit; cursor: pointer; }
@media (max-width: 900px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .card { padding: 16px; } .kpis { gap: 10px; } .search-box { width: 100%; } }
</style>
