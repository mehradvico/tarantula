<template>
  <div class="page">
    <div class="intro">
      <h2 class="large-title">کاربر</h2><NuxtLink class="history-link" to="/history">مشاهده تمام تاریخچه کسب‌وکار</NuxtLink>
      <p class="sub">{{ $t("آمار ثبت‌نام و خرید کاربران پاستیل") }}</p>
    </div>

    <BusinessState :state="state" @retry="reload" />

    <template v-if="data">
      <div class="kpis">
        <div class="card kpi"><p class="label">{{ $t("همه‌ی کاربرها") }}</p><p class="value tabular">{{ $t(nf.format(data.total)) }}</p></div>
        <div class="card kpi"><p class="label">{{ $t("خریدار (تا امروز)") }}</p><p class="value tabular">{{ $t(nf.format(data.buyers)) }}</p><p class="hint">{{ $t(percent(data.buyers, data.total)) }} {{ $t("از کاربرها") }}</p></div>
        <div class="card kpi"><p class="label">{{ $t("خریدار تکراری") }}</p><p class="value tabular">{{ $t(nf.format(data.repeatBuyers)) }}</p><p class="hint">{{ $t(percent(data.repeatBuyers, data.buyers)) }} {{ $t("از خریداران") }}</p></div>
      </div>

      <div class="grid">
        <section class="card" aria-labelledby="signup-h">
          <h3 id="signup-h" class="card-title">{{ $t("ثبت‌نام ۳۰ روز اخیر") }}</h3>
          <div v-if="data.signups30Days.length" class="bars" role="img" :aria-label="$t(`ثبت‌نام روزانه، بیشترین ${maxSignup}`)">
            <div v-for="d in data.signups30Days" :key="d.day" class="bar-col" :title="$t(`${d.day}: ${d.count}`)">
              <i :style="{ height: `${Math.max(4, (d.count / maxSignup) * 100)}%` }" />
            </div>
          </div>
          <p class="hint">{{ $t("بیشترین در یک روز:") }} <strong class="tabular">{{ $t(nf.format(maxSignup)) }}</strong></p>
        </section>

        <section class="card" aria-labelledby="src-h">
          <h3 id="src-h" class="card-title">{{ $t("از کجا آمده‌اند") }}</h3>
          <ul class="list">
            <li v-for="s in data.sources" :key="s.source">
              <div class="row"><span>{{ $t(SOURCE_LABEL[s.name] ?? s.name) }}</span><span class="n tabular">{{ $t(nf.format(s.users)) }}</span></div>
              <div class="bar"><i :style="{ width: `${(s.users / data.total) * 100}%` }" /></div>
            </li>
          </ul>
        </section>

        <section class="card wide" aria-labelledby="other-responses-h">
          <h3 id="other-responses-h" class="card-title">{{ $t("پاسخ‌های گزینهٔ «سایر»") }}</h3>
          <BusinessState :state="responseState" @retry="reloadResponses" />
          <template v-if="responseState === 'ready' && responsePage">
            <ul v-if="responsePage.responses.length" class="answers">
              <li v-for="(answer, index) in responsePage.responses" :key="index" dir="auto">{{ answer }}</li>
            </ul>
            <p v-else class="hint">{{ $t("توضیحی برای نمایش ثبت نشده است.") }}</p>
          </template>
          <div v-if="cursors.length > 1 || responsePage?.nextBefore" class="pagination">
            <button type="button" :disabled="cursors.length === 1 || responseState === 'loading'" @click="previousPage">{{ $t("قبلی") }}</button>
            <button type="button" :disabled="responseState !== 'ready' || !responsePage?.nextBefore" @click="nextPage">{{ $t("بعدی") }}</button>
          </div>
        </section>

        <section class="card wide" aria-labelledby="top-h">
          <h3 id="top-h" class="card-title">{{ $t("بیشترین خرید") }}</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th scope="col">کاربر</th><th scope="col">{{ $t("تعداد خرید") }}</th><th scope="col">{{ $t("جمع (تومان)") }}</th></tr></thead>
              <tbody>
                <tr v-for="u in data.topSpenders" :key="u.userId">
                  <td>{{ u.name || $t('بدون نام') }} <small class="uid tabular" dir="ltr">#{{ $t(u.userId) }}</small></td>
                  <td class="tabular">{{ $t(nf.format(u.purchases)) }}</td>
                  <td class="tabular">{{ $t(nf.format(u.spent)) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { SOURCE_LABEL, useBusiness, type UsersReport } from '~/composables/useBusiness'
const localeUi = useLocale()


definePageMeta({ title: 'کاربران' })

const nf = localeUi.numberFormatter()
const { data, state, reload } = useBusiness<UsersReport>('users')
const cursors = ref<(string | null)[]>([null])
const responseQuery = computed<Record<string, string>>(() => {
  const query: Record<string, string> = {}
  const before = cursors.value.at(-1)
  if (before) query.before = before
  return query
})
const { data: responsePage, state: responseState, reload: reloadResponses } =
  useBusiness<{ responses: string[]; nextBefore: string | null }>('registration-other-responses', responseQuery)

function previousPage() {
  if (cursors.value.length <= 1 || responseState.value === 'loading') return
  cursors.value.pop()
  void reloadResponses()
}

function nextPage() {
  if (!responsePage.value?.nextBefore || responseState.value !== 'ready') return
  cursors.value.push(responsePage.value.nextBefore)
  void reloadResponses()
}

const maxSignup = computed(() => Math.max(1, ...(data.value?.signups30Days.map((d) => d.count) ?? [1])))
const percent = (a: number, b: number) => (b ? `${nf.format(Math.round((a / b) * 100))}٪` : '—')
</script>

<style scoped>
.answers { margin: 0; padding-inline-start: 1.5rem; }
.answers li { padding-block: .4rem; white-space: pre-wrap; overflow-wrap: anywhere; }
.pagination { display: flex; gap: .5rem; }
.pagination button { min-block-size: 44px; padding-inline: 1rem; }
.history-link { display: inline-flex; align-items: center; min-block-size: 44px; color: var(--tint-text); text-decoration: underline; text-underline-offset: 4px; }
.history-link:hover { color: var(--label); }
.uid { color: var(--label-3); font-size: var(--t-caption); margin-inline-start: 6px; }
.page { max-width: 1180px; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.intro { margin-bottom: 6px; }
.large-title { font-size: var(--t-large-title); font-weight: 600; line-height: 1.2; }
.sub { margin-top: 4px; color: var(--label-2); font-size: var(--t-callout); }
.kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 16px; }
.grid > * { min-width: 0; }
.wide { grid-column: 1 / -1; }
.card { padding: 22px; display: flex; flex-direction: column; gap: 12px; }
.card-title { font-size: var(--t-headline); font-weight: 600; }
.label { color: var(--label-2); font-size: var(--t-subhead); }
.value { font-size: 1.875rem; font-weight: 600; color: var(--tint); line-height: 1.2; }
.hint { color: var(--label-3); font-size: var(--t-footnote); }
.hint strong { color: var(--label-2); }
.bars { display: flex; align-items: flex-end; gap: 4px; height: 150px; }
.bar-col { flex: 1; height: 100%; display: flex; align-items: flex-end; }
.bar-col i { width: 100%; border-radius: 4px 4px 2px 2px; background: var(--tint); opacity: 0.9; }
.list { margin: 0; padding: 0; list-style: none; display: grid; gap: 14px; }
.row { display: flex; justify-content: space-between; gap: 12px; font-size: var(--t-callout); }
.n { font-weight: 600; color: var(--tint-text); }
.bar { height: 6px; margin-top: 8px; border-radius: 3px; background: rgb(255 255 255 / 0.08); overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--tint); }
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: var(--t-callout); }
th { text-align: start; color: var(--label-3); font-weight: 600; font-size: var(--t-footnote); padding: 8px 10px; }
td { padding: 12px 10px; border-top: 1px solid var(--separator-soft); }
@media (max-width: 960px) { .grid, .kpis { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 767px) { .card { padding: 18px; } }
</style>
