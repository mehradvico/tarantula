<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>ریزش خرید و رزرو</h2><p>مراحل تبدیل، خطاهای ثبت‌شده و استفاده از امکانات در نشست‌های دارای خرید و بدون خرید.</p></div>
      <label>بازه
        <select v-model.number="hours" class="workspace-button">
          <option :value="1">۱ ساعت اخیر</option><option :value="6">۶ ساعت اخیر</option><option :value="24">۲۴ ساعت اخیر</option>
          <option :value="168">۷ روز اخیر</option><option :value="720">۳۰ روز اخیر</option>
        </select>
      </label>
    </header>
    <nav class="workspace-actions" aria-label="جزئیات ریزش">
      <NuxtLink class="workspace-button" :to="{ path: '/analytics/paths', query: { hours } }">مسیرها از صفحهٔ ورود</NuxtLink>
      <NuxtLink class="workspace-button" :to="{ path: '/analytics/sessions', query: { hours } }">جزئیات مرحله‌به‌مرحلهٔ نشست</NuxtLink>
      <NuxtLink class="workspace-button" :to="{ path: '/reports/explore', query: { source: 'usage' } }">گزارش‌ساز استفاده از امکانات</NuxtLink>
    </nav>
    <p v-if="status === 'pending'" class="card workspace-panel" role="status">در حال خواندن رویدادها…</p>
    <section v-else-if="error" class="card workspace-panel">
      <p role="alert">{{ behaviorError(error) }}</p>
      <button class="workspace-button" @click="refresh()">تلاش دوباره</button>
    </section>
    <ProductDashboard v-else-if="data" :data="data" :hours="hours" :example="false" />
  </div>
</template>

<script setup lang="ts">
import { behaviorError } from '~/utils/behavior'
import type { ProductAnalytics } from '~/utils/dashboard'

definePageMeta({ title: 'ریزش خرید و رزرو', alias: ['/analytics/ecommerce'] })
const hours = ref(24)
const { data, error, status, refresh } = useFetch<ProductAnalytics>('/api/product-analytics', { query: { hours } })
</script>
