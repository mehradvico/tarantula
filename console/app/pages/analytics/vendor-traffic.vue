<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>بازدید و لینک نمایندگی</h2><p>بازدید صفحهٔ نمایندگی و ورودی لینک‌های اختصاصی آن را اندازه بگیر.</p></div>
      <NuxtLink class="workspace-button" to="/vendors">فهرست Vendorها</NuxtLink>
    </header>
    <section class="card workspace-panel workspace-list">
      <div class="workspace-fields">
        <label>نوع نمایندگی
          <select v-model="kind"><option v-for="(label, key) in KIND_LABEL" :key="key" :value="key">{{ label }}</option></select>
        </label>
        <label>جست‌وجوی نام یا شهر<input v-model.trim="search" placeholder="نام یا شهر نمایندگی" /></label>
        <label>نام نمایندگی
          <select v-model="selected">
            <option value="">انتخاب نمایندگی</option>
            <option v-for="row in choices" :key="row.id" :value="row.id">{{ row.label }}</option>
          </select>
        </label>
        <label>بازه
          <select v-model.number="days"><option :value="7">۷ روز کامل و امروز</option><option :value="30">۳۰ روز کامل و امروز</option></select>
        </label>
      </div>
      <BusinessState v-if="vendorState !== 'ready'" :state="vendorState" @retry="reload" />
      <p v-if="!selected && vendorState === 'ready'">برای دیدن گزارش، یک نمایندگی انتخاب کن.</p>
    </section>
    <section v-if="selected" class="card workspace-panel workspace-list">
      <h3>بازدید در بازهٔ انتخابی</h3>
      <p v-if="status === 'pending'" role="status">در حال دریافت بازدیدها…</p>
      <div v-else-if="error"><p role="alert">{{ behaviorError(error) }}</p><button class="workspace-button" @click="refresh()">تلاش دوباره</button></div>
      <dl v-else-if="data" class="activity-kpis">
        <div class="card workspace-panel"><dt>بازدید صفحه</dt><dd>{{ numbers.format(data.pageViews) }}</dd></div>
        <div class="card workspace-panel"><dt>بازدیدکنندهٔ صفحه</dt><dd>{{ numbers.format(data.pageVisitors) }}</dd></div>
        <div class="card workspace-panel"><dt>ورود از لینک</dt><dd>{{ numbers.format(data.linkEntries) }}</dd></div>
        <div class="card workspace-panel"><dt>بازدیدکنندهٔ لینک</dt><dd>{{ numbers.format(data.linkVisitors) }}</dd></div>
      </dl>
      <p>ورود از لینک با رویداد SDK پس از بازشدن مقصد و ثبت رضایت سنجیده می‌شود.</p>
    </section>
    <section v-if="selected" class="card workspace-panel workspace-list">
      <h3>لینک‌های اختصاصی نمایندگی</h3>
      <form class="workspace-form" @submit.prevent="createLink">
        <label>نام لینک<input v-model.trim="linkName" required maxlength="100" placeholder="مثلاً بیوی اینستاگرام" /></label>
        <button type="submit" class="workspace-button primary" :disabled="saving || !linkName">ساخت لینک</button>
      </form>
      <p v-if="linksError" role="alert">خواندن لینک‌های ذخیره‌شده انجام نشد.</p>
      <p v-if="message" role="status">{{ message }}</p>
      <article v-for="link in links" :key="link.id" class="workspace-heading">
        <div><strong>{{ link.value.name }}</strong> · <bdi dir="ltr">{{ link.value.url }}</bdi></div>
        <div class="workspace-actions">
          <span v-if="data && (trafficByLink[link.id] || !data.linksCapped)">{{ numbers.format(trafficByLink[link.id]?.visitors ?? 0) }} بازدیدکننده در بازه</span>
          <span v-else-if="data?.linksCapped">خارج از ۱۰۰ لینک پرتردد</span>
          <button type="button" class="workspace-button" @click="copy(link.value.url)">کپی لینک</button>
        </div>
      </article>
      <p v-if="data?.links.some(row => !links?.some(link => link.id === row.id))">بخشی از ورودی‌ها به لینک‌های ساخته‌شده در نسخهٔ قبلی تعلق دارد.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { behaviorError } from '~/utils/behavior'
import { KIND_LABEL, useBusiness, type VendorKindName, type VendorsReport } from '~/composables/useBusiness'
import { numbers } from '~/utils/dashboard'
import { eligibleVendor, vendorProfile, type VendorLink, type VendorTrafficReport } from '~/utils/vendorTraffic'

definePageMeta({ title: 'بازدید و لینک نمایندگی' })
const route = useRoute()
const initial = typeof route.query.vendor === 'string' && vendorProfile(route.query.vendor) ? route.query.vendor : ''
const initialKind = initial.split(':')[0] as VendorKindName
const kind = ref<VendorKindName>(initial ? initialKind : 'store')
const search = ref('')
const selected = ref(initial)
const days = ref(7)
const { data: vendors, state: vendorState, reload } = useBusiness<VendorsReport>('vendors')
const choices = computed(() => (vendors.value?.vendors ?? [])
  .filter(row => row.facts.kind === kind.value && eligibleVendor(row))
  .map(({ facts }) => ({ id: `${facts.kind}:${facts.id}`, label: [facts.name, facts.city].filter(Boolean).join(' · ') }))
  .filter(row => row.id === selected.value || row.label.toLocaleLowerCase().includes(search.value.toLocaleLowerCase())))
watch(kind, () => { selected.value = ''; search.value = '' })

const query = computed(() => ({ vendor: selected.value, days: days.value }))
const endpoint = '/api/analytics/vendor-links'
const reportKey = computed(() => `vendor-traffic:${selected.value}:${days.value}`)
const linksKey = computed(() => `vendor-links:${selected.value}`)
const { data, status, error, refresh } = useAsyncData(reportKey, (_, { signal }) => selected.value
  ? $fetch<VendorTrafficReport>('/api/analytics/vendor-traffic', { query: query.value, signal }) : Promise.resolve(null))
const { data: links, error: linksError, refresh: refreshLinks } = useAsyncData(linksKey, (_, { signal }) => selected.value
  ? $fetch<VendorLink[]>(endpoint, { query: { vendor: selected.value }, signal }) : Promise.resolve([]))
const trafficByLink = computed(() => Object.fromEntries((data.value?.links ?? []).map(row => [row.id, row])))
const linkName = ref('')
const saving = ref(false)
const message = ref('')
watch(selected, () => { message.value = ''; linkName.value = '' })

async function createLink() {
  const vendor = selected.value
  if (!linkName.value || !vendor || saving.value) return
  saving.value = true
  message.value = ''
  try {
    await $fetch(endpoint, { method: 'POST', body: { vendor, name: linkName.value } })
    if (selected.value !== vendor) return
    await refreshLinks()
    linkName.value = ''
    message.value = 'لینک نمایندگی ذخیره شد.'
  } catch (failure) {
    const response = failure as { statusCode?: number }
    if (selected.value === vendor) message.value = response.statusCode === 404 ? 'این نمایندگی در فهرست موارد قابل انتشار پاستیل نیست.'
      : response.statusCode === 503 ? 'برای تأیید نمایندگی، اتصال پاستیل لازم است.' : 'ساخت لینک انجام نشد.'
  } finally { saving.value = false }
}

async function copy(url: string) {
  try { await navigator.clipboard.writeText(url); message.value = 'لینک کپی شد.' }
  catch { message.value = 'مرورگر اجازهٔ کپی نداد. می‌توانی نشانی را از روی صفحه برداری.' }
}
</script>
