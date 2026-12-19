<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>داشبورد تیم</h2><p>گزارش‌های سنجاق‌شده از گزارش‌ساز، با دادهٔ روز پروژه.</p></div>
      <div class="workspace-actions">
        <NuxtLink class="workspace-button" to="/">نمای کلی پاستیل</NuxtLink>
        <NuxtLink class="workspace-button primary" to="/team-reports">مدیریت گزارش‌ها</NuxtLink>
      </div>
    </header>
    <p v-if="status === 'pending'" role="status">در حال بارگیری داشبورد…</p>
    <div v-else-if="error" class="card workspace-panel" role="alert">
      <p>داشبورد تیم در دسترس نیست.</p><button class="workspace-button" @click="refresh()">تلاش دوباره</button>
    </div>
    <p v-else-if="!pinned.length" class="card workspace-panel">برای اضافه کردن یک کارت، «نمایش در داشبورد تیم» را هنگام ذخیرهٔ گزارش انتخاب کن.</p>
    <div v-else class="workspace-grid">
      <TeamReportCard v-for="report in pinned.slice(0, visible)" :key="`${report.id}-${report.revision}`" :report="report" />
    </div>
    <button v-if="pinned.length > visible && !error" class="workspace-button" @click="visible += 6">نمایش کارت‌های بیشتر</button>
  </div>
</template>

<script setup lang="ts">
import type { SavedReport } from '~/utils/teamReports'

definePageMeta({ title: 'داشبورد تیم' })
const { data, status, error, refresh } = useFetch<SavedReport[]>('/api/team-reports')
const pinned = computed(() => (data.value ?? []).filter(report => report.value.pinned))
const visible = ref(6)
</script>
