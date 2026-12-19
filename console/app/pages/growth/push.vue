<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>اعلان پوش پاستیل</h2><p>پیام و زمان‌بندی را در سرویس پاستیل مدیریت کن و نتیجهٔ پذیرش ارسال را ببین.</p></div>
      <button v-if="data?.permissions.create" class="workspace-button primary" @click="newMessage">پیام جدید</button>
    </header>
    <p v-if="status === 'pending'" role="status">در حال دریافت پیام‌ها از API پاستیل…</p>
    <section v-else-if="error" class="card workspace-panel" role="alert">
      <p>{{ errorMessage(error) }}</p>
      <button class="workspace-button" @click="refresh()">تلاش دوباره</button>
    </section>
    <template v-else>
      <section v-if="draft" class="card workspace-panel">
        <form class="workspace-form" @submit.prevent="save">
          <div class="workspace-heading">
            <h3>{{ draft.id ? 'ویرایش پیام' : 'ساخت پیام' }}</h3>
            <button type="button" class="workspace-button" :disabled="busy" @click="draft = undefined">بستن</button>
          </div>
          <label>عنوان فارسی<input v-model.trim="draft.title" required maxlength="100" /></label>
          <label>متن فارسی<textarea v-model.trim="draft.body" required maxlength="400" rows="3" /></label>
          <div class="workspace-fields">
            <label>لینک مقصد<input v-model.trim="draft.url" dir="ltr" maxlength="1000" placeholder="https://pastil.pet/" /></label>
            <label>شناسهٔ تصویر پاستیل<input v-model.number="draft.pictureId" required type="number" min="1" dir="ltr" /></label>
            <label>برچسب پیام<input v-model.trim="draft.tag" maxlength="64" dir="auto" /></label>
            <label>گروه گیرنده
              <select v-model.number="draft.pushMessageTypeId" required>
                <option :value="0" disabled>انتخاب گروه</option>
                <option v-if="draft.pushMessageTypeId && !audiences.some(row => row.id === draft?.pushMessageTypeId)" :value="draft.pushMessageTypeId">
                  {{ draft.audience || `گروه ${numbers.format(draft.pushMessageTypeId)}` }}
                </option>
                <option v-for="group in audiences" :key="group.id" :value="group.id">{{ group.name }}</option>
              </select>
            </label>
            <label>شناسهٔ کاربر (گیرندهٔ تکی)
              <input :value="draft.userId ?? ''" type="number" min="1" dir="ltr" placeholder="اختیاری"
                @input="draft.userId = ($event.target as HTMLInputElement).valueAsNumber || null" />
            </label>
            <label>زمان ارسال به وقت تهران (اختیاری)
              <input :value="draft.sendDate?.slice(0, 16) ?? ''" type="datetime-local" dir="ltr"
                @change="draft.sendDate = ($event.target as HTMLInputElement).value || null" />
            </label>
            <label>تکرار
              <select v-model.number="draft.recurrenceType">
                <option :value="0">یک‌باره</option><option :value="1">روزانه</option><option :value="2">هفتگی</option>
                <option :value="3">ماهانه</option><option :value="4">سالانه</option>
              </select>
            </label>
          </div>
          <label class="inline-field"><input v-model="draft.autoSend" type="checkbox" /> زمان‌بندی تکرارشونده در پاستیل</label>
          <p v-if="audienceError" role="alert">گروه‌های گیرنده خوانده نشدند. دسترسی «کدها» در پاستیل را بررسی کن.</p>
          <button type="submit" class="workspace-button primary" :disabled="busy || !draft.pushMessageTypeId">{{ draft.sendDate ? 'ذخیرهٔ پیام و زمان‌بندی' : 'ذخیرهٔ پیام' }}</button>
        </form>
      </section>
      <section v-if="preview" class="card workspace-panel workspace-list" aria-labelledby="preview-title">
        <div class="workspace-heading">
          <h3 id="preview-title">پیش‌نمایش ارسال</h3>
          <button class="workspace-button" :disabled="busy" @click="preview = undefined">بستن</button>
        </div>
        <strong>{{ preview.prepared.title }}</strong>
        <p>{{ preview.prepared.body }}</p>
        <p>گیرنده {{ target(preview.prepared) }}</p>
        <p v-if="preview.prepared.url" dir="ltr">{{ preview.prepared.url }}</p>
        <p v-if="preview.prepared.sendDate || preview.prepared.autoSend">این پیام در پاستیل زمان‌بندی شده است.</p>
        <div v-else-if="data?.permissions.broadcast && !preview.prepared.lastSentDate && !blocked(preview.prepared.id)" class="workspace-actions">
          <button class="workspace-button primary" :disabled="busy" @click="send">تأیید و ارسال به گیرندگان</button>
        </div>
      </section>
      <p v-if="message" class="card workspace-panel" role="status">{{ message }}</p>
      <p v-if="!data?.messages.length" class="card workspace-panel">پیامی برای این صفحه وجود ندارد.</p>
      <div v-else class="workspace-list">
        <article v-for="item in data.messages" :key="item.id" class="card workspace-panel workspace-heading">
          <div>
            <h3>{{ item.title }}</h3>
            <p>{{ target(item) }}<span v-if="item.sendDate"> · {{ formatDate(item.sendDate) }}</span></p>
            <p v-if="item.delivery">{{ deliveryText(item.delivery) }}</p>
          </div>
          <div class="workspace-actions">
            <button class="workspace-button" :disabled="busy" @click="open(item.id, false)">پیش‌نمایش</button>
            <button v-if="data.permissions.edit" class="workspace-button" :disabled="busy" @click="open(item.id, true)">ویرایش</button>
          </div>
        </article>
        <nav class="workspace-actions" aria-label="صفحه‌بندی پیام‌ها">
          <button class="workspace-button" :disabled="page <= 1 || busy" @click="page--">صفحهٔ قبل</button>
          <span>صفحهٔ {{ numbers.format(page) }} · {{ numbers.format(data.total) }} پیام</span>
          <button class="workspace-button" :disabled="page * 25 >= data.total || busy" @click="page++">صفحهٔ بعد</button>
        </nav>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { numbers } from '~/utils/dashboard'
import type { PushDelivery, PushList, PushMessage } from '~/utils/push'

definePageMeta({ title: 'اعلان پوش' })
const endpoint = '/api/growth/push'
const page = ref(1)
const { data, error, status, refresh } = useFetch<PushList>(endpoint, { query: { page } })
const busy = ref(false)
const message = ref('')
const audienceError = ref(false)
const audiences = ref<{ id: number; name: string }[]>([])
const draft = ref<PushMessage>()
const draftRevision = ref('')
const preview = ref<{ prepared: PushMessage; revision: string }>()
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' })

function formatDate(value: string) {
  const timestamp = new Date(value.includes('T') && !/(?:Z|[+-]\d\d:\d\d)$/.test(value) ? `${value}+03:30` : value)
  return Number.isNaN(timestamp.getTime()) ? value : date.format(timestamp)
}

function target(item: PushMessage) {
  return item.userId ? `کاربر شمارهٔ ${numbers.format(item.userId)}`
    : item.audience || audiences.value.find(row => row.id === item.pushMessageTypeId)?.name
      || `گروه شمارهٔ ${numbers.format(item.pushMessageTypeId)}`
}

function deliveryText(delivery: PushDelivery) {
  if (delivery.state === 'accepted') return `پذیرفته‌شده ${numbers.format(delivery.sent ?? 0)} · ناموفق ${numbers.format(delivery.failed ?? 0)}`
  if (delivery.state === 'rejected') return 'پاستیل درخواست ارسال را رد کرد.'
  if (delivery.state === 'sending') return 'ارسال ثبت شده و در انتظار نتیجهٔ سرویس پاستیل است.'
  return 'نتیجهٔ ارسال نامشخص است. وضعیت را در سرویس پاستیل بررسی کن.'
}

function errorMessage(failure: unknown) {
  const response = failure as { statusCode?: number; statusMessage?: string; data?: { statusMessage?: string } }
  const reason = response.data?.statusMessage ?? response.statusMessage
  if (reason === 'pastil_admin_session_required' || response.statusCode === 401) return 'برای دسترسی به پوش، با حساب ادمین پاستیل وارد شو.'
  if (response.statusCode === 403) return 'حساب فعلی مجوز این عملیات را در پاستیل ندارد.'
  if (reason === 'push_delivery_unknown') return 'نتیجهٔ ارسال نامشخص است. وضعیت را در سرویس پاستیل بررسی کن.'
  if (reason === 'push_provider_rejected') return 'پاستیل ارسال را رد کرد. تنظیم گیرنده و اشتراک پوش فعال را بررسی کن.'
  if (response.statusCode === 409) return 'پیام تغییر کرده، زمان‌بندی شده یا درخواست ارسال آن قبلاً ثبت شده است.'
  if (response.statusCode === 422 || response.statusCode === 400) return 'عنوان و متن فارسی، تصویر، گیرنده و زمان‌بندی پیام را بررسی کن.'
  return 'سرویس پوش پاستیل پاسخ قابل استفاده نداد.'
}

async function loadAudiences() {
  if (audiences.value.length) return
  audienceError.value = false
  try { audiences.value = await $fetch<typeof audiences.value>(`${endpoint}/audiences`) }
  catch { audienceError.value = true }
}

function newMessage() {
  preview.value = undefined
  message.value = ''
  draftRevision.value = ''
  draft.value = { id: 0, title: '', body: '', url: '', tag: '', pictureId: 0, pushMessageTypeId: 0, userId: null, sendDate: null, autoSend: false, recurrenceType: 0 }
  void loadAudiences()
}

async function open(id: number, edit: boolean) {
  busy.value = true
  message.value = ''
  try {
    const prepared = await $fetch<NonNullable<typeof preview.value>>(endpoint, { method: 'POST', body: { action: 'preview', id } })
    if (edit) {
      preview.value = undefined
      draftRevision.value = prepared.revision
      draft.value = { ...prepared.prepared }
      void loadAudiences()
    } else {
      draft.value = undefined
      preview.value = prepared
      if (!prepared.prepared.userId && !prepared.prepared.audience) void loadAudiences()
    }
  } catch (failure) { message.value = errorMessage(failure) }
  finally { busy.value = false }
}

async function save() {
  if (!draft.value || busy.value) return
  busy.value = true
  message.value = ''
  try {
    await $fetch(endpoint, { method: 'POST', body: { ...draft.value, action: draft.value.id ? 'edit' : 'create', revision: draftRevision.value } })
    draft.value = undefined
    message.value = 'پیام در پاستیل ذخیره شد.'
    await refresh()
  } catch (failure) { message.value = errorMessage(failure) }
  finally { busy.value = false }
}

function blocked(id: number) {
  const delivery = data.value?.messages.find(row => row.id === id)?.delivery
  return !!delivery && delivery.state !== 'rejected'
}

async function send() {
  if (!preview.value || busy.value) return
  busy.value = true
  message.value = ''
  try {
    const { delivery } = await $fetch<{ delivery: PushDelivery }>(endpoint, {
      method: 'POST', body: { action: 'broadcast', id: preview.value.prepared.id, revision: preview.value.revision, confirm: 'send' },
    })
    preview.value = undefined
    message.value = deliveryText(delivery)
  } catch (failure) { message.value = errorMessage(failure) }
  finally {
    busy.value = false
    await refresh()
  }
}
</script>

<style scoped>
.workspace-panel .inline-field { display: flex; align-items: center; gap: 8px; }
</style>
