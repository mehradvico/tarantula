<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>عملکرد بازاریابی</h2><p>منبع ورود، نشست‌های هر کمپین و سهم نشست‌هایی که به خرید ثبت‌شده رسیدند.</p></div>
      <NuxtLink class="workspace-button primary" to="/marketing/campaigns">ساخت لینک UTM</NuxtLink>
    </header>
    <CampaignPerformance auto />
    <nav class="workspace-actions" aria-label="ابزارهای بازاریابی">
      <NuxtLink class="workspace-button" to="/analytics/friction">ریزش خرید و رزرو</NuxtLink>
      <NuxtLink class="workspace-button" to="/growth/experiments">آزمایش A/B</NuxtLink>
      <NuxtLink class="workspace-button" to="/growth/push">اعلان پوش</NuxtLink>
      <NuxtLink class="workspace-button" :to="{ path: '/reports/explore', query: { source: 'campaigns' } }">گزارش‌ساز کمپین</NuxtLink>
    </nav>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ title: 'عملکرد بازاریابی', alias: ['/analytics/acquisition'] })
</script>
