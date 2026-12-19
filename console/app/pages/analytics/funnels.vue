<template>
  <div class="data-tool">
    <header><h2>قیف رفتار</h2><p>مراحل را انتخاب کن تا تعداد نشست‌های عبوری و ریزش هر مرحله را ببینی.</p></header>
    <form class="card panel" @submit.prevent="load">
      <div class="actions">
        <button class="tool-button" type="button" @click="preset('purchase')">مراحل خرید کالا</button>
        <button class="tool-button" type="button" @click="preset('booking')">مراحل رزرو خدمات</button>
      </div>
      <ol class="stages">
        <li v-for="(row, index) in stages" :key="index">
          <label>مرحلهٔ {{ numbers.format(index + 1) }} <select v-model="row.event"><option v-for="event in allowed" :key="event" :value="event">{{ behaviorEventLabel(event) }}</option></select></label>
          <button type="button" class="tool-button" :disabled="index === 0" :aria-label="`بالا بردن مرحلهٔ ${numbers.format(index + 1)}`" @click="move(index, -1)">↑</button>
          <button type="button" class="tool-button" :disabled="index === stages.length - 1" :aria-label="`پایین بردن مرحلهٔ ${numbers.format(index + 1)}`" @click="move(index, 1)">↓</button>
          <button type="button" class="tool-button" :disabled="stages.length === 2" :aria-label="`حذف مرحلهٔ ${numbers.format(index + 1)}`" @click="stages.splice(index, 1)">حذف</button>
        </li>
      </ol>
      <div class="actions">
        <button class="tool-button" type="button" :disabled="stages.length >= 8" @click="stages.push({ event: '$pageview' })">افزودن مرحله</button>
        <label>بازه <select v-model.number="hours"><option v-for="period in reportPeriods" :key="period.value" :value="period.value">{{ period.label }}</option><option :value="720">۳۰ روز اخیر</option></select></label>
        <label>مهلت از مرحلهٔ اول (دقیقه) <input v-model.number="minutes" type="number" min="1" max="1440" required /></label>
        <button type="submit" class="tool-button" :disabled="loading">{{ loading ? 'در حال محاسبه…' : 'محاسبهٔ قیف' }}</button>
      </div>
    </form>
    <template v-if="error"><p class="failure" role="alert">{{ behaviorError(error) }}</p><NuxtLink class="tool-button" to="/bi?view=health">سلامت اتصال‌ها</NuxtLink></template>
    <section v-else-if="report" class="card panel" aria-labelledby="funnel-result">
      <h3 id="funnel-result">عبور و ریزش مرحله‌ها</h3>
      <p>نشست‌ها باید به‌ترتیب زمانی و با فاصلهٔ حداکثر {{ numbers.format(report.minutes) }} دقیقه از مرحلهٔ اول پیش بروند.</p>
      <ol class="results">
        <li v-for="(row, index) in report.stages" :key="index">
          <strong>{{ numbers.format(index + 1) }}. {{ behaviorEventLabel(row.key) }}</strong><bdi>{{ numbers.format(row.sessions) }} نشست</bdi>
          <progress :value="row.sessions" :max="Math.max(1, report.stages[0]?.sessions ?? 0)" :aria-label="behaviorEventLabel(row.key)" />
          <small v-if="index && report.stages[index - 1]?.sessions">ریزش {{ share(report.stages[index - 1]!.sessions - row.sessions, report.stages[index - 1]!.sessions) }} از مرحلهٔ قبل</small>
        </li>
      </ol>
      <p v-if="!report.stages[0]?.sessions">رویداد مرحلهٔ اول در این بازه ثبت نشده است.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { behaviorError, behaviorEventLabel, reportPeriods } from '~/utils/behavior'
import { numbers, share, type Count } from '~/utils/dashboard'

definePageMeta({ title: 'قیف رفتار' })
const pathways = {
  purchase: ['view_item', 'add_to_cart', 'begin_checkout', 'purchase'],
  booking: ['view_service', 'booking_started', 'booking_slot_selected', 'booking_payment_started', 'booking_paid'],
}
const allowed = ['$pageview', '$click', ...pathways.purchase, ...pathways.booking, 'checkout_failed', 'payment_failed', 'booking_slot_failed', 'booking_payment_failed', 'checkout_outcome_unknown']
const stages = ref(pathways.purchase.map(event => ({ event })))
const hours = ref(24)
const minutes = ref(60)
const report = shallowRef<{ minutes: number; stages: Count[] }>()
const error = shallowRef<unknown>()
const loading = ref(false)
let request: AbortController | undefined

function preset(kind: keyof typeof pathways) { stages.value = pathways[kind].map(event => ({ event })) }
function move(index: number, offset: number) {
  const row = stages.value[index]
  if (!row || !stages.value[index + offset]) return
  stages.value.splice(index, 1)
  stages.value.splice(index + offset, 0, row)
}

async function load() {
  request?.abort()
  const controller = new AbortController()
  request = controller
  error.value = undefined
  report.value = undefined
  loading.value = true
  try {
    const data = await $fetch<{ minutes: number; stages: Count[] }>('/api/behavior/funnel', {
      query: { hours: hours.value, minutes: minutes.value, stages: stages.value.map(row => row.event).join(',') }, signal: controller.signal,
    })
    if (!controller.signal.aborted) report.value = data
  } catch (failure) {
    if (!controller.signal.aborted) error.value = failure
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

onMounted(load)
onBeforeUnmount(() => request?.abort())
</script>

<style scoped>
.stages, .results { list-style: none; padding: 0; display: grid; gap: 8px; }
.stages li { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; }
.stages label { display: grid; gap: 4px; min-inline-size: min(250px, 100%); }
.actions input { min-block-size: 44px; inline-size: 10rem; padding-inline: 8px; border: 1px solid var(--separator-soft); border-radius: var(--r-md); color: var(--label); background: var(--surface-3); }
.results li { display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; gap: 6px; padding-block: 8px; border-block-end: 1px solid var(--separator-soft); }
.results progress { inline-size: 100%; accent-color: var(--tint); }
.results small { color: var(--label-2); }
</style>
