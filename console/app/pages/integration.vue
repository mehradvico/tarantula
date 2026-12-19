<template>
  <div class="page">
    <section class="card" aria-labelledby="install-h">
      <header class="card-head">
        <div>
          <h3 id="install-h" class="card-title">نصب SDK روی سایت</h3>
          <p class="muted">این کد را قبل از بسته شدن <code dir="ltr">&lt;/body&gt;</code> بگذارید. کلید نوشتن عمومی است و فقط اجازه‌ی ارسال رویداد می‌دهد.</p>
        </div>
        <button type="button" class="copy" :disabled="!snippet" @click="copy">
          <component :is="copied ? Check : Copy" :size="17" />{{ copied ? 'کپی شد' : 'کپی' }}
        </button>
      </header>
      <pre v-if="snippet" dir="ltr" class="code"><code>{{ snippet }}</code></pre>
      <p v-else class="muted" role="alert">آدرس SDK یا مقصد ارسال رویداد معتبر نیست. تنظیمات عمومی پروژه را بررسی کنید.</p>
      <p class="muted">تا وقتی User رضایت تحلیل ندهد، رویدادی ارسال نمی‌شود.</p>
      <p v-if="copyError" class="muted" role="status">کپی خودکار ممکن نبود. می‌توانید کد را انتخاب و کپی کنید.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { Check, Copy } from 'lucide-vue-next'
definePageMeta({ title: 'نصب SDK' })
const config = useRuntimeConfig()
const origin = useRequestURL().origin
const scriptValue = (value: string) => JSON.stringify(value).replaceAll('<', '\\u003c')
function webUrl(value: unknown, base?: string) {
  try {
    const url = new URL(String(value), base)
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) return url.href
  } catch { /* Invalid configuration is shown in the panel. */ }
  return ''
}
const snippet = computed(() => {
  const sdkUrl = webUrl(config.public.sdkUrl, origin)
  const collectUrl = webUrl(config.public.collectUrl)
  if (!sdkUrl || !collectUrl || !config.public.writeKey) return ''
  const src = sdkUrl.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
  return `<script src="${src}"><\/script>
<script>
  tarantula.init({
    key: ${scriptValue(String(config.public.writeKey))},
    endpoint: ${scriptValue(collectUrl)},
  });
  // Run only after analytics consent:
  // tarantula.setConsent('analytics');
<\/script>`
})

const copied = ref(false)
const copyError = ref(false)
async function copy() {
  copyError.value = false
  try {
    await navigator.clipboard.writeText(snippet.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 1800)
  } catch {
    copied.value = false
    copyError.value = true
  }
}
</script>

<style scoped>
.page { max-width: 1180px; margin-inline: auto; }
.card { padding: 24px; display: flex; flex-direction: column; gap: 14px; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.card-title { font-size: var(--t-headline); font-weight: 800; }
.muted { color: var(--label-2); font-size: var(--t-subhead); line-height: 1.6; }
.copy { display: inline-flex; align-items: center; gap: 8px; min-height: var(--target); padding-inline: 18px; border-radius: var(--r-pill); background: var(--tint); color: var(--on-tint); font-weight: 800; font-size: var(--t-subhead); transition: background-color 0.2s ease, transform 0.2s var(--ease); }
.copy:hover { background: var(--tint-text); }
.copy:active { transform: scale(0.97); }
.code { margin: 0; padding: 16px 18px; border-radius: var(--r-md); background: #000; border: 1px solid var(--separator-soft); overflow-x: auto; font-size: var(--t-footnote); line-height: 1.7; color: #ffd9bd; font-family: ui-monospace, 'Cascadia Code', Consolas, monospace; }
code { font-family: ui-monospace, 'Cascadia Code', Consolas, monospace; font-size: 0.9em; background: rgb(255 255 255 / 0.08); padding: 1px 6px; border-radius: 6px; }
</style>
