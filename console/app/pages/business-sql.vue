<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>گزارش‌های SQL پاستیل</h2><p>پرس‌وجوهای فقط‌خواندنی روی نماهای گزارش‌گیری پاستیل.</p></div>
      <NuxtLink class="workspace-button" to="/team-reports">گزارش‌های تیم</NuxtLink>
    </header>
    <BusinessSqlPanel />
  </div>
</template>

<script setup lang="ts">
definePageMeta({ title: 'گزارش‌های SQL' })
</script>
