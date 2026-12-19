<template>
  <div class="overview">
    <header class="overview-header">
      <div>
        <h2>{{ $t('نمای کلی') }}</h2>
        <p>{{ $t('وضعیت زنده‌ی پروژه‌ی') }} <strong>Pastil</strong></p>
      </div>
      <nav class="overview-actions" :aria-label="copy('گزارش‌ها و داشبوردها', 'Reports and dashboards')">
        <NuxtLink to="/dashboards"><LayoutDashboard :size="17" aria-hidden="true" />{{ copy('داشبوردها', 'Dashboards') }}</NuxtLink>
        <NuxtLink to="/bi"><TableProperties :size="17" aria-hidden="true" />{{ $t('فضای کار گزارش‌ها') }}</NuxtLink>
      </nav>
    </header>

    <OverviewCommerce />

    <section class="overview-section" aria-labelledby="business-heading">
      <h3 id="business-heading">{{ copy('شاخص‌های کسب‌وکار', 'Business metrics') }}</h3>
      <BusinessState :state="bizState" @retry="bizReload" />
      <div v-if="bizData" class="overview-metrics">
        <NuxtLink to="/users" class="card metric">
          <div class="metric-caption"><Users :size="16" aria-hidden="true" />{{ copy('کاربران', 'Users') }}</div>
          <strong class="metric-value tabular">{{ nf.format(bizData.users) }}</strong>
          <span>{{ nf.format(bizData.newUsers7Days) }} {{ copy('کاربر جدید در ۷ روز', 'new in 7 days') }}</span>
          <span>{{ nf.format(bizData.buyers30Days) }} {{ copy('خریدار در ۳۰ روز', 'buyers in 30 days') }}</span>
        </NuxtLink>
        <NuxtLink to="/vendors" class="card metric">
          <div class="metric-caption"><Store :size="16" aria-hidden="true" />{{ copy('کسب‌وکارها', 'Vendors') }}</div>
          <strong class="metric-value tabular">{{ nf.format(vendorTotal) }}</strong>
          <span>{{ nf.format(vendorVisible) }} {{ copy('نمایان در سایت', 'visible on the site') }}</span>
          <span>{{ nf.format(bizData.providers) }} {{ copy('ارائه‌دهنده', 'providers') }}</span>
        </NuxtLink>
        <div class="card metric">
          <div class="metric-caption"><BarChart3 :size="16" aria-hidden="true" />{{ $t('فروش فروشگاه') }}</div>
          <strong class="metric-value tabular">{{ nf.format(bizData.shop30Days.count) }}</strong>
          <span>{{ copy('خرید در ۳۰ روز', 'purchases in 30 days') }}</span>
          <span>{{ nf.format(bizData.shop30Days.amount) }} {{ $t('تومان') }}</span>
        </div>
        <div class="card metric">
          <div class="metric-caption"><Activity :size="16" aria-hidden="true" />{{ copy('سبدهای رهاشده', 'Abandoned carts') }}</div>
          <strong class="metric-value tabular">{{ nf.format(bizData.abandonedCarts7Days.count) }}</strong>
          <span>{{ copy('سبد در ۷ روز', 'carts in 7 days') }}</span>
          <span>{{ nf.format(bizData.abandonedCarts7Days.amount) }} {{ $t('تومان') }}</span>
        </div>
      </div>
    </section>

    <section class="overview-section" aria-labelledby="activity-heading">
      <h3 id="activity-heading">{{ copy('فعالیت زنده', 'Live activity') }}</h3>
      <div class="overview-grid">
        <article class="card widget" aria-labelledby="live-heading">
          <header class="widget-header">
            <div>
              <h4 id="live-heading">{{ copy('کاربران آنلاین', 'Online users') }}</h4>
              <p v-if="snapshot">{{ copy('بازهٔ فعالیت', 'Activity window') }} · {{ nf.format(snapshot.windowSeconds / 60) }} {{ copy('دقیقه', 'min') }}</p>
            </div>
            <span class="live-status" :class="status" role="status"><i />{{ $t(statusText) }}</span>
          </header>
          <div class="live-totals">
            <strong class="tabular">{{ snapshot ? nf.format(snapshot.onlineUsers) : '—' }}</strong>
            <span v-if="snapshot">{{ nf.format(snapshot.signedInUsers) }} {{ copy('واردشده به حساب', 'signed in') }}</span>
          </div>
          <LiveSparkline v-if="history.length > 1" :values="history" />
          <p v-else-if="status !== 'error'" class="widget-empty">{{ copy('در حال دریافت نمونه‌های فعالیت…', 'Collecting activity samples…') }}</p>
          <p v-if="status === 'error'" class="live-error" role="alert">{{ $t('اتصال به API برقرار نشد:') }} {{ $t(message) }}</p>
        </article>

        <article class="card widget" aria-labelledby="pages-heading">
          <header class="widget-header">
            <div>
              <h4 id="pages-heading">{{ $t('صفحه‌های فعلی') }}</h4>
              <p>{{ copy('آخرین صفحهٔ دیده‌شده توسط هر کاربر', 'Last page seen by each user') }}</p>
            </div>
          </header>
          <ul v-if="snapshot?.topPages.length" class="ranking">
            <li v-for="entry in snapshot.topPages" :key="entry.path">
              <div class="ranking-row">
                <span :title="entry.path">{{ $t(pageTitle(entry.path)) }}</span>
                <strong class="tabular">{{ nf.format(entry.users) }}</strong>
              </div>
              <div class="bar" aria-hidden="true"><i :style="{ inlineSize: (entry.users / maxUsers) * 100 + '%' }" /></div>
            </li>
          </ul>
          <p v-else class="widget-empty">
            {{ snapshot ? $t('هنوز صفحه‌ی فعالی دیده نشده.') : copy('دادهٔ زنده هنوز دریافت نشده است.', 'Live data has yet to arrive.') }}
          </p>
        </article>
      </div>
    </section>

    <section v-if="bizData" class="overview-grid" :aria-label="copy('جزئیات کسب‌وکار', 'Business details')">
      <article class="card widget" aria-labelledby="sales-heading">
        <header class="widget-header">
          <div>
            <h3 id="sales-heading">{{ copy('فروش و رزرو', 'Sales and bookings') }}</h3>
            <p>{{ copy('۳۰ روز اخیر', 'Last 30 days') }}</p>
          </div>
        </header>
        <div class="overview-table">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ copy('نوع', 'Type') }}</th>
                <th scope="col">{{ copy('تعداد', 'Count') }}</th>
                <th scope="col">{{ copy('مبلغ (تومان)', 'Amount (toman)') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{{ $t('فروش فروشگاه') }}</th>
                <td>{{ nf.format(bizData.shop30Days.count) }}</td>
                <td>{{ nf.format(bizData.shop30Days.amount) }}</td>
              </tr>
              <tr>
                <th scope="row">{{ copy('رزرو', 'Bookings') }}</th>
                <td>{{ nf.format(bizData.reserves30Days.count) }}</td>
                <td>{{ nf.format(bizData.reserves30Days.amount) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>

      <article class="card widget" aria-labelledby="vendors-heading">
        <header class="widget-header">
          <div>
            <h3 id="vendors-heading">{{ copy('نمایانی کسب‌وکارها', 'Vendor visibility') }}</h3>
            <p>{{ copy('تعداد نمایان در سایت از کل هر گروه', 'Visible vendors out of each category total') }}</p>
          </div>
        </header>
        <ul v-if="bizData.vendors.length" class="ranking">
          <li v-for="entry in bizData.vendors" :key="entry.kind">
            <div class="ranking-row">
              <span>{{ $t(KIND_LABEL[entry.kind]) }}</span>
              <strong class="tabular">{{ nf.format(entry.visible) }} {{ copy('از', 'of') }} {{ nf.format(entry.total) }}</strong>
            </div>
            <div class="bar" aria-hidden="true"><i :style="{ inlineSize: (entry.total ? (entry.visible / entry.total) * 100 : 0) + '%' }" /></div>
          </li>
        </ul>
        <p v-else class="widget-empty">{{ copy('کسب‌وکاری ثبت نشده است.', 'No vendors recorded.') }}</p>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { Activity, BarChart3, LayoutDashboard, Store, TableProperties, Users } from 'lucide-vue-next'
import { KIND_LABEL, type Overview } from '~/composables/useBusiness'
import { pageTitle } from '~/utils/pageTitle'

definePageMeta({ title: 'نمای کلی' })

const ui = useLocale()
const nf = ui.numberFormatter()
const copy = (fa: string, en: string) => ui.language.value === 'fa' ? fa : en
const { data: bizData, state: bizState, reload: bizReload } = useBusiness<Overview>('overview')
const vendorTotal = computed(() => bizData.value?.vendors.reduce((n, v) => n + v.total, 0) ?? 0)
const vendorVisible = computed(() => bizData.value?.vendors.reduce((n, v) => n + v.visible, 0) ?? 0)
const { snapshot, status, message, history } = useLive()
const maxUsers = computed(() => Math.max(1, ...(snapshot.value?.topPages.map(page => page.users) ?? [])))
const statusText = computed(() => ({ live: 'زنده', connecting: 'در حال اتصال…', error: 'قطع شد' })[status.value])
</script>

<style scoped>
.overview { max-inline-size: 1440px; margin-inline: auto; display: grid; gap: 24px; }
.overview-header, .overview-actions, .widget-header, .metric-caption, .ranking-row, .live-totals {
  display: flex;
  align-items: center;
  gap: 10px;
}
.overview-header, .widget-header, .ranking-row { justify-content: space-between; }
.overview-header, .overview-actions, .widget-header { flex-wrap: wrap; }
.overview-header { padding-block-end: 16px; border-block-end: 1px solid var(--separator); }
.overview-header h2 { font-size: var(--t-large-title); line-height: 1.4; font-weight: 650; }
.overview-header p, .widget-header p { margin-block-start: 4px; font-size: var(--t-footnote); color: var(--label-2); }
.overview-header strong { color: var(--tint-text); }
.overview-actions a {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-block-size: 44px;
  padding-inline: 12px;
  border: 1px solid var(--separator);
  border-radius: 9px;
  background: var(--surface-1);
  color: var(--label);
  font-size: var(--t-footnote);
}
.overview a:hover { border-color: var(--tint); }
.overview a:focus-visible { outline: 2px solid var(--tint); outline-offset: 3px; }
.overview-section { display: grid; gap: 12px; }
.overview-section > h3 { font-size: var(--t-headline); font-weight: 600; }
.overview-grid, .overview-metrics { display: grid; gap: 14px; }
.overview-grid { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
.overview-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.metric, .widget { min-inline-size: 0; padding: clamp(14px, 2vw, 22px); border-radius: 14px; background: var(--surface-1); }
.metric { display: grid; align-content: start; gap: 5px; color: var(--label); font-size: var(--t-footnote); }
.metric > span { color: var(--label-2); }
.metric-caption { line-height: 1.55; color: var(--label-2); }
.metric-caption svg { flex-shrink: 0; color: var(--tint-text); }
.metric-value, .live-totals strong { font-size: clamp(1.65rem, 2.5vw, 2.25rem); font-weight: 650; line-height: 1.4; }
.widget { display: flex; flex-direction: column; gap: 14px; }
.widget-header { align-items: flex-start; padding-block-end: 12px; border-block-end: 1px solid var(--separator-soft); }
.widget-header :is(h3, h4) { font-size: var(--t-headline); font-weight: 600; }
.live-totals { align-items: baseline; flex-wrap: wrap; }
.live-totals span, .widget-empty { font-size: var(--t-footnote); color: var(--label-2); }
.live-status { display: inline-flex; align-items: center; gap: 7px; color: var(--label-2); font-size: var(--t-footnote); }
.live-status i { inline-size: 8px; block-size: 8px; border-radius: 50%; background: var(--warn); }
.live-status.live { color: var(--ok); }
.live-status.live i { background: var(--ok); }
.live-status.error i { background: var(--bad); }
.live-error { color: #ff9b94; font-size: var(--t-subhead); overflow-wrap: anywhere; }
.widget-empty { display: grid; place-items: center; min-block-size: 78px; text-align: center; }
.ranking { display: grid; align-content: start; gap: 11px; list-style: none; margin: 0; padding: 0; }
.ranking-row { font-size: var(--t-footnote); }
.ranking-row span { overflow-wrap: anywhere; }
.ranking-row strong { white-space: nowrap; font-weight: 600; }
.bar { block-size: 5px; margin-block-start: 6px; border-radius: var(--r-pill); background: var(--surface-3); }
.bar i { display: block; block-size: 100%; border-radius: inherit; background: var(--tint); }
.overview-table { overflow-x: auto; }
.overview-table table { inline-size: 100%; border-collapse: collapse; font-size: var(--t-footnote); }
.overview-table :is(th, td) { padding: 10px 7px; border-block-end: 1px solid var(--separator-soft); text-align: start; }
.overview-table :is(td, thead th:nth-child(n+2)) { text-align: end; white-space: nowrap; }
.overview-table td { font-variant-numeric: tabular-nums; }
.overview-table th { font-weight: 600; }
.overview-table thead th { color: var(--label-2); }
@media (max-width: 1080px) { .overview-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 820px) { .overview-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 400px) { .overview-metrics { grid-template-columns: minmax(0, 1fr); } }
</style>
