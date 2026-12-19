<template>
  <div class="data-tool">
    <header><h2>پروژه و کلیدها</h2><p>هویت پروژه، مقصد SDK و تطابق کلید ارسال را بررسی کن.</p></header>
    <section class="card panel">
      <h3>اتصال پروژهٔ فعال</h3>
      <p v-if="status === 'pending'" role="status">در حال بررسی اتصال…</p>
      <p v-else-if="error" class="failure" role="alert">{{ behaviorError(error) }}</p>
      <dl v-else-if="data" class="metadata">
        <div><dt>پروژه</dt><dd>{{ data.name }} · <bdi>{{ data.id }}</bdi></dd></div>
        <div><dt>مبدأهای مجاز برای ارسال</dt><dd><ul v-if="data.allowedOrigins.length"><li v-for="origin in data.allowedOrigins" :key="origin"><bdi>{{ origin }}</bdi></li></ul><span v-else>در توسعه محدود نشده است</span></dd></div>
        <div><dt>کلید عمومی ارسال</dt><dd><bdi>{{ writeKey }}</bdi></dd></div>
        <div><dt>تطابق با پروژه</dt><dd :class="{ failure: !data.writeKeyMatches }">{{ data.writeKeyMatches ? 'همان پروژه' : 'کلید نوشتن و خواندن متعلق به یک پروژه نیستند' }}</dd></div>
        <div><dt>مقصد رویداد SDK</dt><dd><bdi>{{ collectUrl }}</bdi></dd></div>
      </dl>
      <div class="actions"><button class="tool-button" type="button" :disabled="status === 'pending'" @click="refresh()">بررسی دوباره</button><NuxtLink class="tool-button" to="/integration">نصب SDK</NuxtLink><NuxtLink class="tool-button" to="/bi?view=health">سلامت اتصال‌ها</NuxtLink></div>
    </section>
    <section class="card panel">
      <h3>ساخت جفت کلید برای پیکربندی سرور</h3>
      <p>کلیدهای تازه در همین تب ساخته می‌شوند. برای فعال‌کردنشان، تنظیمات API و کنسول و در صورت تغییر کلید ارسال، پیکربندی SDK را هماهنگ کن. کلید خواندن فقط باید در تنظیمات سمت سرور قرار بگیرد.</p>
      <div class="actions"><button class="tool-button" type="button" @click="generate">ساخت کلید تازه</button><button v-if="generated" class="tool-button" type="button" @click="generated = undefined">پاک‌کردن از صفحه</button></div>
      <p v-if="keyError" class="failure" role="alert">ساخت کلید در این مرورگر ممکن نشد.</p>
      <dl v-if="generated" class="metadata"><div><dt>کلید عمومی تازه</dt><dd><bdi>{{ generated.write }}</bdi></dd></div><div><dt>کلید محرمانهٔ تازه</dt><dd><bdi>{{ generated.read }}</bdi></dd></div></dl>
    </section>
  </div>
</template>

<script setup lang="ts">
import { behaviorError } from '~/utils/behavior'

definePageMeta({ title: 'پروژه و کلیدها', alias: ['/settings'] })
const { public: { writeKey, collectUrl } } = useRuntimeConfig()
const { data, error, status, refresh } = useAsyncData('project-metadata', (_, { signal }) =>
  $fetch<{ id: string; name: string; allowedOrigins: string[]; writeKeyMatches: boolean }>('/api/project', { signal }), { server: false })
const generated = shallowRef<{ write: string; read: string }>()
const keyError = ref(false)
function randomKey(prefix: string) {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return prefix + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}
function generate() {
  keyError.value = false
  try { generated.value = { write: randomKey('tk_'), read: randomKey('rk_') } }
  catch { keyError.value = true }
}
</script>

<style scoped>
.metadata { margin: 0; }
.metadata div { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr); gap: 12px; border-block-end: 1px solid var(--separator-soft); padding: 9px 0; }
.metadata dt { color: var(--label-2); }
.metadata dd { margin: 0; }
.metadata ul { padding-inline-start: 18px; }
</style>
