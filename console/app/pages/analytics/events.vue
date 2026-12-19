<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>تحلیل رویدادها</h2><p>روند بازدید، نشست و رویدادهای ثبت‌شده در پاستیل.</p></div>
      <NuxtLink class="workspace-button" to="/analytics/goals">هدف‌های تبدیل</NuxtLink>
    </header>
    <div class="card workspace-panel workspace-fields">
      <label>بازه
        <select v-model.number="days">
          <option :value="7">۷ روز کامل و امروز</option><option :value="30">۳۰ روز کامل و امروز</option>
        </select>
      </label>
      <label>صفحه
        <select v-model="page">
          <option value="">همهٔ صفحه‌ها</option>
          <option v-if="page && !data?.pages.some(item => item.key === page)" :value="page">{{ page }}</option>
          <option v-for="item in data?.pages" :key="item.key" :value="item.key">{{ journeyPageLabel(item.key) }} · {{ item.key }}</option>
        </select>
      </label>
    </div>
    <p v-if="status === 'pending'" role="status">در حال دریافت رویدادها…</p>
    <section v-else-if="error" class="card workspace-panel">
      <p role="alert">{{ behaviorError(error) }}</p>
      <button class="workspace-button" @click="refresh()">تلاش دوباره</button>
    </section>
    <template v-else-if="data">
      <dl class="activity-kpis">
        <div v-for="metric in metrics" :key="metric.key" class="card workspace-panel">
          <dt>{{ metric.label }}</dt><dd>{{ numbers.format(data.totals[metric.key]) }}</dd>
        </div>
      </dl>
      <section class="card workspace-panel workspace-list">
        <header class="workspace-heading">
          <div><h3>روند روزانه</h3><p>روزها به وقت تهران هستند. امروز ممکن است هنوز کامل نباشد.</p></div>
          <label>شاخص نمودار
            <select v-model="selected">
              <option v-for="metric in metrics" :key="metric.key" :value="metric.key">{{ metric.label }}</option>
            </select>
          </label>
        </header>
        <ReportChart v-if="data.totals.events" :groups="data.daily.map(row => ({ key: dayLabel(row.day), value: row.counts[selected] }))"
          :label="chartLabel" view="line" />
        <p v-else>در بازه و صفحهٔ انتخابی رویدادی ثبت نشده است.</p>
      </section>
      <div class="workspace-grid">
        <section class="card workspace-panel workspace-list">
          <h3>نوع رویدادها</h3>
          <AnalysisTable :rows="eventRows" :fields="eventFields" />
        </section>
        <section class="card workspace-panel workspace-list">
          <div><h3>صفحه‌های پربازدید</h3><p>بر اساس کل بازدیدهای این بازه.</p></div>
          <AnalysisTable :rows="pageRows" :fields="pageFields" drill @detail="selectPage" />
        </section>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { dayLabel, numbers } from '~/utils/dashboard'
import { behaviorError, behaviorEventLabel } from '~/utils/behavior'
import { journeyPageLabel } from '~/utils/journey'
import type { ActivityReport } from '~/utils/activity'
import type { AnalysisRow, Field } from '~/utils/analysis'

definePageMeta({ title: 'تحلیل رویدادها' })

const days = ref(7)
const page = ref('')
const metrics = [
  { key: 'visitors', label: 'بازدیدکنندگان' }, { key: 'sessions', label: 'نشست‌ها' },
  { key: 'pageViews', label: 'بازدید صفحه' }, { key: 'events', label: 'رویدادها' },
] as const
const selected = ref<typeof metrics[number]['key']>('pageViews')
const chartLabel = computed(() => metrics.find(metric => metric.key === selected.value)?.label ?? '')
const query = computed(() => ({ days: days.value, page: page.value || undefined }))
const { data, error, status, refresh } = useFetch<ActivityReport>('/api/analytics/events', { query })
const eventFields: Field[] = [{ key: 'label', label: 'رویداد' }, { key: 'key', label: 'نام فنی' }, { key: 'count', label: 'تعداد', numeric: true }]
const pageFields: Field[] = [{ key: 'label', label: 'صفحه' }, { key: 'key', label: 'مسیر' }, { key: 'count', label: 'بازدید', numeric: true }]
const eventRows = computed(() => (data.value?.eventTypes ?? []).map(row => ({ ...row, label: behaviorEventLabel(row.key) ?? row.key })))
const pageRows = computed(() => (data.value?.pages ?? []).map(row => ({ ...row, label: journeyPageLabel(row.key) ?? row.key })))

function selectPage(row: AnalysisRow) {
  if (typeof row.key === 'string') page.value = row.key
}
</script>
