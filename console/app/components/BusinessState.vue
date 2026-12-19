<template>
  <div v-if="state === 'loading'" class="note" role="status"><Loader2 :size="22" class="spin" /><span>{{ $t("در حال خواندن داده‌ی کسب‌وکار…") }}</span></div>
  <div v-else-if="state !== 'ready'" class="note" :class="state === 'not_connected' ? 'warn' : 'bad'" role="alert">
    <TriangleAlert :size="24" />
    <div>
      <strong>{{ $t(messages[state][0]) }}</strong>
      <p>{{ $t(messages[state][1]) }}</p>
      <div class="state-actions">
        <button type="button" class="retry" @click="emit('retry')">{{ $t("تلاش دوباره") }}</button>
        <NuxtLink v-if="sample" :to="{ path: route.path, query: { ...route.query, example: '1' } }">دیدن دادهٔ نمونه</NuxtLink>
        <NuxtLink v-if="route.path !== '/connections'" to="/connections?view=health">بررسی اتصال</NuxtLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Loader2, TriangleAlert } from 'lucide-vue-next'
import type { BusinessState } from '~/composables/useBusiness'

defineProps<{ state: BusinessState; sample?: boolean }>()
const emit = defineEmits<{ retry: [] }>()
const route = useRoute()
const messages = {
  not_connected: ['اتصال پاستیل تنظیم نشده', 'API پاسخ می‌دهد. برای گزارش واقعی Vendor و User، اتصال فقط‌خواندنی پاستیل باید تنظیم شود.'],
  offline: ['API تارانتولا پاسخ نداد', 'آدرس یا اجرای سرویس را در بخش بررسی اتصال ببین.'],
  unauthorized: ['دسترسی خواندن تأیید نشد', 'کلید خواندن پروژه در تنظیمات سمت سرور کنسول را بررسی کن.'],
  unsupported: ['این گزارش در نسخهٔ متصل موجود نیست', 'نسخهٔ API و آدرس اتصال را بررسی کن.'],
  error: ['خواندن گزارش انجام نشد', 'API نتوانست گزارش را از منبع داده بخواند. بررسی اتصال مشخص می‌کند کدام منبع پاسخ می‌دهد.'],
}
</script>

<style scoped>
.note { display: flex; align-items: center; gap: 14px; padding: 18px 20px; border-radius: var(--r-lg); background: rgb(255 255 255 / 0.05); color: var(--label-2); font-size: var(--t-subhead); }
.note p { margin: 2px 0 0; color: var(--label-2); }
.note strong { color: var(--label); }
.note > svg { flex-shrink: 0; align-self: start; }
.note.warn { background: rgb(255 214 10 / 0.1); color: var(--warn); }
.note.bad { background: rgb(255 69 58 / 0.12); color: var(--bad); }
.state-actions { display: flex; gap: 8px 14px; align-items: center; flex-wrap: wrap; margin-block-start: 10px; }
.state-actions a { display: inline-flex; align-items: center; min-height: var(--target); color: var(--tint-text); text-decoration: underline; }
.retry { min-height: var(--target); padding-inline: 14px; border-radius: var(--r-sm); border: 1px solid var(--separator); color: var(--label); font-weight: 800; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .spin { animation: none; } }
</style>
