<template>
  <div class="data-tool">
    <header><h2>مشاور رشد</h2><p>پیشنهاد بررسی بر اساس قیف، نشانه‌های پرداخت و عملکرد لینک‌های همین پروژه</p></header>
    <div class="actions">
      <label>بازه <select v-model.number="hours"><option v-for="period in reportPeriods" :key="period.value" :value="period.value">{{ period.label }}</option></select></label>
      <button type="button" class="tool-button" :disabled="status === 'pending'" @click="refresh()">تازه‌سازی</button>
    </div>
    <p v-if="status === 'pending'" role="status">در حال تحلیل داده‌ها…</p>
    <template v-else-if="error"><p class="failure" role="alert">{{ behaviorError(error) }}</p><NuxtLink class="tool-button" to="/bi?view=health">سلامت اتصال‌ها</NuxtLink></template>
    <template v-else-if="data">
      <p v-if="!data.sessions">در این بازه نشست قابل استفاده ثبت نشده است.</p>
      <template v-else>
        <p>{{ numbers.format(data.sessions) }} نشست مشاهده‌شده در بازهٔ انتخابی</p>
        <div class="split insights">
          <section v-for="item in flows" :key="item.title" class="card panel">
            <h3>{{ item.title }}</h3>
            <template v-if="item.loss">
              <p>بیشترین افت ثبت‌شده بین <strong>{{ label(item.loss.before.key) }}</strong> و <strong>{{ label(item.loss.after.key) }}</strong> بود. {{ numbers.format(item.loss.lost) }} از {{ numbers.format(item.loss.before.sessions) }} نشست به مرحلهٔ بعد نرسیدند ({{ share(item.loss.lost, item.loss.before.sessions) }}).</p>
              <p>برای بررسی این مرحله، مسیر و توالی نشست‌ها را باز کن و دنبال خطاهای همان صفحه بگرد.</p>
            </template>
            <p v-else>{{ item.hasEntry ? 'در مراحل ثبت‌شدهٔ این قیف افتی دیده نشد.' : 'مرحلهٔ ورود به این قیف در این بازه ثبت نشده است. پوشش SDK را بررسی کن.' }}</p>
            <p v-if="item.recordedIssue">بیشترین نشانهٔ ثبت‌شده پس از شروع پرداخت: {{ label(item.recordedIssue.key) }} در {{ numbers.format(item.recordedIssue.sessions) }} نشست.</p>
            <p v-if="item.unknown">برای {{ numbers.format(item.unknown) }} نشست ناتمام نشانه‌ای ثبت نشده است.</p>
            <p v-if="item.beforePayment">پیش از شروع پرداخت، «{{ label(item.beforePayment.key) }}» در {{ numbers.format(item.beforePayment.sessions) }} نشست ثبت شد.</p>
            <div class="actions"><NuxtLink class="tool-button" :to="`/journey?hours=${hours}`">مسیر کاربران</NuxtLink><NuxtLink class="tool-button" to="/analytics/sessions">بازپخش نشست</NuxtLink></div>
          </section>
        </div>
        <section class="card panel">
          <h3>کمپین‌ها</h3>
          <p v-if="topCampaign">«<bdi>{{ topCampaign.campaign || topCampaign.source }}</bdi>» در میان ردیف‌های گزارش بیشترین نشست برچسب‌دار را داشت. {{ numbers.format(topCampaign.sessions) }} نشست و {{ numbers.format(topCampaign.purchases) }} خرید ثبت‌شده در همان نشست.</p>
          <p v-else>در این بازه کمپین برچسب‌دار قابل گزارش ثبت نشده است.</p>
          <NuxtLink class="tool-button" to="/campaigns">عملکرد کمپین و ساخت UTM</NuxtLink>
        </section>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { behaviorError, reportPeriods } from '~/utils/behavior'
import { eventLabels, numbers, share, type Count, type ProductAnalytics } from '~/utils/dashboard'

definePageMeta({ title: 'مشاور رشد' })
const hours = ref(24)
const { data, status, error, refresh } = useAsyncData('growth-advisor', (_, { signal }) =>
  $fetch<ProductAnalytics>('/api/product-analytics', { query: { hours: hours.value }, signal }), { server: false, watch: [hours] })

function label(key: string) { return eventLabels[key] ?? key }

function flow(title: string, stages: Count[], outcomes: Count[], issues: Count[]) {
  const loss = stages.slice(1).map((after, index) => {
    const before = stages[index]!
    return { before, after, lost: before.sessions - after.sessions }
  }).filter(step => step.lost > 0).sort((a, b) => b.lost - a.lost)[0]
  return {
    title, loss, hasEntry: Boolean(stages[0]?.sessions), recordedIssue: outcomes.find(row => row.key !== 'no_signal' && row.sessions > 0),
    unknown: outcomes.find(row => row.key === 'no_signal')?.sessions ?? 0, beforePayment: issues[0],
  }
}

const flows = computed(() => {
  if (!data.value) return []
  const { funnel, checkoutOutcomes, preCheckoutIssues, booking } = data.value
  const result = [flow('خرید کالا', funnel, checkoutOutcomes, preCheckoutIssues ?? [])]
  if (booking) result.push(flow('رزرو خدمات', booking.funnel, booking.outcomes, booking.prePaymentIssues))
  return result
})
const topCampaign = computed(() => data.value?.campaigns?.reduce<(NonNullable<ProductAnalytics['campaigns']>[number]) | undefined>(
  (largest, row) => !largest || row.sessions > largest.sessions ? row : largest, undefined))
</script>

<style scoped>
.insights { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.panel > a { justify-self: start; }
@media (max-width: 760px) { .insights { grid-template-columns: 1fr; } }
</style>
