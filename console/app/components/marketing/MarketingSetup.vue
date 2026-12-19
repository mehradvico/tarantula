<template>
  <section class="report-setup" aria-labelledby="marketing-setup-title">
    <header><div><h3 id="marketing-setup-title">راه‌اندازی گزارش‌های تیم</h3><p>پنج گزارش آماده را به کتابخانه اضافه کنید و دریافت هفتگیِ نمای کلی را در صندوق داخلی فعال کنید.</p></div></header>
    <form @submit.prevent="configure">
      <label>ساعت دریافت هفتگی به وقت تهران<select v-model.number="hour" :disabled="busy"><option v-for="value in 24" :key="value" :value="value - 1">{{ nf.format(value - 1) }}:۰۰</option></select></label>
      <button class="primary" type="submit" :disabled="busy">{{ busy ? 'در حال ثبت تنظیمات…' : 'ذخیره گزارش‌ها و فعال‌سازی دریافت هفتگی' }}</button>
    </form>
    <p>گزارش‌های موجود تغییر نمی‌کنند؛ گزارش جدید با فیلتر فعلی و بازهٔ چرخان ۳۰ روزه ساخته می‌شود. دریافت هفتگی، نمای کلی را با تنظیمات ذخیره‌شده اجرا می‌کند.</p>
    <p>این کار ایمیل ارسال نمی‌کند. ارسال به اعضای تیم را پس از تنظیم سرویس ایمیل و گیرنده‌های مجاز، از «ارسال دوره‌ای» فعال کنید.</p>
    <div class="links"><NuxtLink to="/bi?tab=library">مشاهده کتابخانه</NuxtLink><NuxtLink to="/bi?tab=subscriptions">صندوق و تنظیم ارسال به تیم</NuxtLink></div>
    <p v-if="message" role="status" :class="{ failed }">{{ message }}</p>
  </section>
</template>
<script setup lang="ts">
import type { MarketingFilters } from '~~/shared/marketing/contracts'
import { validateSavedMarketingState, type SavedMarketingState } from '~~/shared/marketing/saved'
import type { BiSubscription } from '~~/shared/bi/types'
const props = defineProps<{ filters: MarketingFilters }>()
const emit = defineEmits<{ configured: [] }>()
const nf = new Intl.NumberFormat('fa-IR'), hour = ref(9), busy = ref(false), message = ref(''), failed = ref(false)
let controller: AbortController | null = null, disposed = false
async function configure() {
  if (busy.value) return
  busy.value = true; message.value = ''; failed.value = false
  controller = new AbortController(); const signal = controller.signal
  let saved = false
  try {
    const before = validateSavedMarketingState(await $fetch('/api/marketing/saved', { signal }))
    const state = validateSavedMarketingState(await $fetch<SavedMarketingState>('/api/marketing/saved', {
      method: 'PATCH', signal, body: { action: 'save_defaults', expectedVersion: before.version,
        spec: { board: 'overview', filters: props.filters, range: { mode: 'rolling', days: 30 } } }
    }))
    saved = true; if (disposed) return; emit('configured')
    const report = state.reports.find(row => row.id === 'marketing_default_overview')
    if (!report) throw Error('missing_report')
    const workspace = await $fetch<{ version: number; uid: number; subscriptions: BiSubscription[] }>('/api/bi/workspace', { signal })
    const existing = workspace.subscriptions.find(row => row.owner === workspace.uid && row.kind === 'marketing'
      && row.contentId === report.id && row.frequency === 'weekly' && !row.emailTo?.length)
    if (!existing?.enabled) {
      await $fetch('/api/bi/workspace', { method: 'PATCH', signal, body: { operation: 'subscription.save',
        expectedVersion: workspace.version, kind: 'marketing', id: report.id, frequency: 'weekly',
        hour: hour.value, timeZone: 'Asia/Tehran', enabled: true, emailTo: [],
        ...(existing ? { subscriptionId: existing.id } : {}) } })
    }
    if (!disposed) message.value = existing?.enabled
      ? 'پنج گزارش در کتابخانه موجودند. دریافت هفتگی داخلی از قبل فعال است؛ ساعت قبلی حفظ شد.'
      : 'پنج گزارش در کتابخانه ذخیره شدند و دریافت هفتگی در صندوق داخلی فعال شد. ارسال ایمیل جداگانه تنظیم می‌شود.'
  } catch (error) {
    if (disposed) return
    failed.value = true
    const status = (error as { statusCode?: number; status?: number }).statusCode ?? (error as { status?: number }).status
    message.value = saved ? 'گزارش‌ها در کتابخانه ذخیره شدند، اما فعال‌سازی دریافت هفتگی انجام نشد. دسترسی، سقف اشتراک‌ها و تغییر هم‌زمان تنظیمات را بررسی و دوباره تلاش کنید.'
      : status === 403 ? 'راه‌اندازی گزارش‌ها فقط برای مالک پروژه مجاز است.' : 'ثبت گزارش‌ها انجام نشد؛ فیلترها، نام‌های موجود و سقف کتابخانه را بررسی کنید.'
  } finally { if (!disposed) busy.value = false }
}
onBeforeUnmount(() => { disposed = true; controller?.abort() })
</script>
<style scoped>
.report-setup{padding:22px;border:1px solid var(--separator);border-radius:16px;background:var(--surface-1)}h3{margin:0;font-size:17px}p{color:var(--label-2);font-size:13px;line-height:1.9;max-inline-size:85ch}form{display:flex;align-items:end;flex-wrap:wrap;gap:16px;margin-block:20px}label{display:grid;gap:8px;font-size:13px}select,button{font:inherit;min-block-size:44px;border:1px solid var(--separator);border-radius:9px;padding:10px 14px;background:var(--surface-2);color:var(--label)}button{cursor:pointer}.primary{background:var(--tint);border-color:var(--tint);color:var(--on-tint)}button:disabled{opacity:.5;cursor:default}.links{display:flex;gap:16px;flex-wrap:wrap}a{display:inline-flex;align-items:center;min-block-size:44px;color:var(--tint-text);font-size:13px}.failed{color:var(--bad)}:focus-visible{outline:2px solid var(--tint);outline-offset:3px}@media(max-width:640px){.report-setup{padding:16px}form>*{inline-size:100%}}
</style>
