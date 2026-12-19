<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>هدف‌های تبدیل</h2><p>ببین چند نشست دست‌کم یک بار به رویداد هدف رسیده‌اند.</p></div>
      <NuxtLink class="workspace-button" to="/analytics/events">رویدادهای ثبت‌شده</NuxtLink>
    </header>
    <section class="card workspace-panel workspace-list">
      <div class="workspace-fields">
        <label>رویداد هدف
          <select v-model="goal">
            <option value="purchase">خرید</option><option value="booking_paid">رزرو پرداخت‌شده</option>
            <option value="begin_checkout">شروع پرداخت خرید</option>
            <option v-for="row in customOptions" :key="row.id" :value="row.value.event">{{ row.value.name }} · {{ row.value.event }}</option>
          </select>
        </label>
        <label>بازه
          <select v-model.number="days">
            <option :value="7">۷ روز کامل و امروز</option><option :value="30">۳۰ روز کامل و امروز</option>
          </select>
        </label>
      </div>
      <p v-if="status === 'pending'" role="status">در حال دریافت نتیجهٔ هدف…</p>
      <div v-else-if="error"><p role="alert">{{ behaviorError(error) }}</p><button class="workspace-button" @click="refresh()">تلاش دوباره</button></div>
      <template v-else-if="data">
        <dl class="activity-kpis">
          <div class="card workspace-panel"><dt>نشست‌ها</dt><dd>{{ numbers.format(data.totals.sessions) }}</dd></div>
          <div class="card workspace-panel"><dt>وقوع هدف</dt><dd>{{ numbers.format(data.totals.goalEvents) }}</dd></div>
          <div class="card workspace-panel"><dt>نشست تبدیل‌شده</dt><dd>{{ numbers.format(data.totals.goalSessions) }}</dd></div>
          <div class="card workspace-panel"><dt>نرخ تبدیل نشست</dt><dd>{{ share(data.totals.goalSessions, data.totals.sessions) }}</dd></div>
        </dl>
        <ReportChart v-if="data.totals.goalEvents" :groups="data.daily.map(row => ({ key: dayLabel(row.day), value: row.counts.goalEvents }))"
          label="وقوع روزانهٔ هدف" view="chart" />
        <p v-else>این رویداد در بازهٔ انتخابی ثبت نشده است.</p>
        <p>یک نشست در نرخ تبدیل فقط یک بار شمرده می‌شود، حتی اگر رویداد هدف چند بار در آن ثبت شده باشد.</p>
      </template>
    </section>
    <section class="card workspace-panel workspace-list">
      <h3>تعریف هدف‌های مشترک پروژه</h3>
      <form class="workspace-form" @submit.prevent="saveGoal">
        <div class="workspace-fields">
          <label>نام هدف<input v-model.trim="name" required maxlength="80" placeholder="مثلاً افزودن به سبد" /></label>
          <label>نام رویداد<input v-model.trim="eventName" required maxlength="64" dir="ltr" placeholder="add_to_cart" /></label>
        </div>
        <div class="workspace-actions">
          <button type="submit" class="workspace-button primary" :disabled="saving">{{ editing ? 'ذخیرهٔ ویرایش' : 'افزودن هدف' }}</button>
          <button v-if="editing" type="button" class="workspace-button" @click="clear">انصراف</button>
        </div>
      </form>
      <p v-if="goalsError" role="alert">خواندن هدف‌های ذخیره‌شده ممکن نبود.</p>
      <p v-if="message" role="status">{{ message }}</p>
      <div v-for="row in saved" :key="row.id" class="workspace-heading">
        <div><strong>{{ row.value.name }}</strong> · <bdi dir="ltr">{{ row.value.event }}</bdi></div>
        <div class="workspace-actions">
          <button class="workspace-button" :disabled="saving" @click="goal = row.value.event">مشاهدهٔ نتیجه</button>
          <button class="workspace-button" :disabled="saving" @click="open(row)">ویرایش</button>
          <button class="workspace-button" :disabled="saving" @click="removeGoal(row)">حذف هدف</button>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { dayLabel, numbers, share } from '~/utils/dashboard'
import { behaviorError } from '~/utils/behavior'
import { isGoalEvent, type ActivityReport, type SavedGoal } from '~/utils/activity'

definePageMeta({ title: 'هدف‌های تبدیل' })
const days = ref(7)
const goal = ref('purchase')
const { data, status, error, refresh } = useFetch<ActivityReport>('/api/analytics/events', { query: { days, goal } })
const endpoint = '/api/analytics/goals'
const { data: saved, error: goalsError, refresh: refreshGoals } = useFetch<SavedGoal[]>(endpoint)
const customOptions = computed(() => (saved.value ?? []).filter(row => !['purchase', 'booking_paid', 'begin_checkout'].includes(row.value.event)))
const editing = shallowRef<SavedGoal>()
const name = ref('')
const eventName = ref('')
const saving = ref(false)
const message = ref('')

function open(row: SavedGoal) {
  editing.value = row
  name.value = row.value.name
  eventName.value = row.value.event
}

function clear() {
  editing.value = undefined
  name.value = ''
  eventName.value = ''
}

async function mutate(payload: Record<string, unknown>, feedback: string) {
  if (saving.value) return false
  saving.value = true
  message.value = ''
  try {
    await $fetch(endpoint, { method: 'POST', body: payload })
    await refreshGoals()
    message.value = feedback
    return true
  } catch (failure) {
    const response = failure as { data?: { statusMessage?: string }; statusCode?: number }
    message.value = response.data?.statusMessage === 'goal_event_exists' ? 'برای این رویداد هدفی از قبل تعریف شده است.'
      : response.statusCode === 409 ? 'هدف در نشست دیگری تغییر کرده است. فهرست را دوباره بررسی کن.' : 'عملیات انجام نشد.'
    if (response.statusCode === 409) await refreshGoals()
    return false
  } finally { saving.value = false }
}

async function saveGoal() {
  const event = eventName.value
  if (!name.value || !isGoalEvent(event)) {
    message.value = 'نام هدف و نام دقیق رویداد ارسال‌شده توسط SDK را وارد کن.'
    return
  }
  const row = editing.value
  if (await mutate({ action: 'save', id: row?.id, revision: row?.revision ?? 0, name: name.value, event }, 'هدف ذخیره شد.')) {
    goal.value = event
    clear()
  }
}

async function removeGoal(row: SavedGoal) {
  if (!window.confirm(`هدف «${row.value.name}» حذف شود؟`)) return
  if (await mutate({ action: 'remove', id: row.id, revision: row.revision }, 'هدف حذف شد.')) {
    if (row.id === editing.value?.id) clear()
    if (goal.value === row.value.event) goal.value = 'purchase'
  }
}
</script>
