<template>
  <aside class="notice" role="status">
    <span>این صفحه با دادهٔ نمونه باز است.</span>
    <NuxtLink :to="{ path: route.path, query: { ...route.query, example: undefined } }">بازگشت به دادهٔ پروژه</NuxtLink>
  </aside>
</template>

<script setup lang="ts">
const route = useRoute()
</script>

<style scoped>
.notice { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 14px; border: 1px solid #674630; border-radius: 12px; background: #2e2018; color: #ffcca4; font-size: .85rem; }
.notice a { display: inline-flex; align-items: center; min-height: 44px; text-decoration: underline; }
</style>
