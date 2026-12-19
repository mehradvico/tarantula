<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>گزارش‌های تیم</h2><p>پرسش را روی فروش، کاربران، Vendorها یا رویدادهای بازاریابی بساز و برای تیم ذخیره کن.</p></div>
      <NuxtLink class="workspace-button primary" to="/reports/explore">ساخت گزارش</NuxtLink>
    </header>
    <nav class="workspace-actions" aria-label="ابزارهای گزارش">
      <NuxtLink class="workspace-button" to="/dashboards">داشبورد تیم</NuxtLink>
      <NuxtLink class="workspace-button" to="/reports/sql">پرس‌وجوهای SQL</NuxtLink>
      <NuxtLink class="workspace-button" to="/bi">کتابخانهٔ گزارش‌های آماده</NuxtLink>
    </nav>
    <p v-if="status === 'pending'" role="status">در حال بارگیری گزارش‌ها…</p>
    <div v-else-if="error" class="card workspace-panel" role="alert">
      <p>گزارش‌های تیم در دسترس نیستند.</p><button class="workspace-button" @click="refresh()">تلاش دوباره</button>
    </div>
    <div v-else-if="!reports?.length" class="card workspace-panel">گزارش‌های ذخیره‌شده برای تیم اینجا دیده می‌شوند.</div>
    <div v-else class="workspace-list">
      <article v-for="report in reports" :key="report.id" class="card workspace-panel workspace-heading">
        <div>
          <h3><NuxtLink :to="{ path: '/reports/explore', query: { report: report.id } }">{{ report.value.name }}</NuxtLink></h3>
          <p>{{ SOURCES[report.value.analysis.source].label }}<template v-if="report.value.pinned"> · در داشبورد تیم</template></p>
        </div>
        <button v-if="confirm !== report.id" class="workspace-button" @click="confirm = report.id">حذف</button>
        <div v-else class="workspace-actions">
          <button class="workspace-button" :disabled="busy" @click="confirm = ''">انصراف</button>
          <button class="workspace-button" :disabled="busy" @click="remove(report)">تأیید حذف گزارش</button>
        </div>
      </article>
    </div>
    <p v-if="message" role="alert">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { SOURCES } from '~/utils/analysis'
import type { SavedReport } from '~/utils/teamReports'

definePageMeta({ title: 'گزارش‌های تیم' })
const { data: reports, status, error, refresh } = useFetch<SavedReport[]>('/api/team-reports')
const confirm = ref('')
const busy = ref(false)
const message = ref('')

async function remove(report: SavedReport) {
  busy.value = true
  message.value = ''
  try {
    await $fetch('/api/team-reports', { method: 'POST', body: { action: 'remove', id: report.id, revision: report.revision } })
    confirm.value = ''
    await refresh()
  } catch {
    message.value = 'حذف گزارش انجام نشد. اگر گزارش ویرایش شده، فهرست را دوباره بارگیری کن.'
    await refresh()
  } finally { busy.value = false }
}
</script>
