<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div>
        <h2>{{ isMessages ? 'پیام‌های داخل اپ' : 'تنظیمات از راه دور' }}</h2>
        <p>{{ isMessages ? 'بنر یا پنجرهٔ داخل پاستیل را با رویداد نمایش و محدودیت تکرار تنظیم کن.' : 'مقدار گزینه‌هایی که اپ از SDK می‌خواند، با امکان انتشار برای بخشی از کاربران.' }}</p>
      </div>
      <span>{{ data?.active ? `نسخهٔ فعال ${numbers.format(data.active.version)}` : 'هنوز نسخه‌ای منتشر نشده' }}</span>
    </header>
    <nav class="workspace-actions" aria-label="تنظیمات رشد">
      <NuxtLink class="workspace-button" to="/growth/config">تنظیمات از راه دور</NuxtLink>
      <NuxtLink class="workspace-button" to="/growth/messages">پیام داخل اپ</NuxtLink>
    </nav>
    <p v-if="status === 'pending'" role="status">در حال بارگیری…</p>
    <section v-else-if="error" class="card workspace-panel" role="alert">
      <p>تنظیمات در دسترس نیستند.</p><button class="workspace-button" @click="refresh()">تلاش دوباره</button>
    </section>
    <section v-else class="card workspace-panel workspace-list">
      <div class="workspace-heading">
        <h3>پیش‌نویس</h3>
        <button class="workspace-button" :disabled="busy || rows.length >= (isMessages ? 50 : 100)" @click="add">{{ isMessages ? 'پیام جدید' : 'گزینهٔ جدید' }}</button>
      </div>
      <form class="workspace-form" @submit.prevent="save">
        <details v-for="(row, index) in rows" :key="row.salt" class="card workspace-panel" :open="index === rows.length - 1">
          <summary>{{ ('name' in row && row.name) || row.key || (isMessages ? 'پیام جدید' : 'گزینهٔ جدید') }}</summary>
          <div class="workspace-fields">
            <label>کلید در SDK<input v-model.trim="row.key" required maxlength="64" dir="ltr" /></label>
            <label>درصد مخاطبان<input v-model.number="row.rollout" type="number" min="0" max="100" required /></label>
            <label class="inline-field"><input v-model="row.enabled" type="checkbox" /> فعال پس از انتشار</label>
          </div>
          <div v-if="'value' in row" class="workspace-fields">
            <label>نوع داده
              <select :value="typeof row.value" @change="changeValue(row, ($event.target as HTMLSelectElement).value)">
                <option value="boolean">روشن یا خاموش</option><option value="number">عدد</option><option value="string">متن</option>
              </select>
            </label>
            <label v-if="typeof row.value === 'boolean'" class="inline-field"><input v-model="row.value" type="checkbox" /> مقدار روشن</label>
            <label v-else-if="typeof row.value === 'number'">مقدار<input v-model.number="row.value" type="number" dir="ltr" step="any" required /></label>
            <label v-else>مقدار<input v-model="row.value" maxlength="1000" /></label>
          </div>
          <template v-else>
            <div class="workspace-fields">
              <label>نام پیام در پنل<input v-model.trim="row.name" maxlength="80" required /></label>
              <label>عنوان قابل نمایش<input v-model.trim="row.title" maxlength="100" required /></label>
              <label>متن پیام<textarea v-model="row.body" rows="2" maxlength="500" /></label>
              <label>رویداد نمایش<input v-model.trim="row.trigger" dir="ltr" maxlength="64" required /></label>
              <label>رویداد هدف<input v-model.trim="row.goal" dir="ltr" maxlength="64" required /></label>
              <label>نوع نمایش<select v-model="row.kind"><option value="banner">بنر</option><option value="dialog">پنجره</option></select></label>
              <label>متن دکمه<input v-model="row.actionLabel" maxlength="40" /></label>
              <label>مسیر مقصد در پاستیل<input v-model.trim="row.href" dir="ltr" maxlength="500" required placeholder="/cart" /></label>
            </div>
            <details>
              <summary>زمان و دفعات نمایش</summary>
              <div class="workspace-fields">
                <label>اولویت<input v-model.number="row.priority" type="number" min="0" max="100" /></label>
                <label>حداکثر در هر نشست<input v-model.number="row.perSession" type="number" min="1" max="5" /></label>
                <label>حداکثر برای هر فرد<input v-model.number="row.maxLifetime" type="number" min="1" max="20" /></label>
                <label>فاصلهٔ نمایش‌ها (ساعت)<input v-model.number="row.cooldownHours" type="number" min="1" max="168" /></label>
                <label>بازهٔ تبدیل (ساعت)<input v-model.number="row.windowHours" type="number" min="1" max="168" /></label>
                <label>شروع UTC (اختیاری)<input :value="row.startsAt ?? ''" dir="ltr" @change="row.startsAt = timeValue($event)" /></label>
                <label>پایان UTC (اختیاری)<input :value="row.endsAt ?? ''" dir="ltr" @change="row.endsAt = timeValue($event)" /></label>
                <label>گروه رفتاری
                  <select :value="row.audience ?? ''" @change="row.audience = ($event.target as HTMLSelectElement).value ? 'viewed_item_without_cart' : undefined">
                    <option value="">همهٔ مخاطبان واجد شرایط</option><option value="viewed_item_without_cart">کالا را دیدند و به سبد اضافه نکردند</option>
                  </select>
                </label>
              </div>
            </details>
          </template>
          <details>
            <summary>شرایط مخاطب</summary>
            <div class="workspace-fields">
              <label v-for="condition in conditions" :key="condition.key">{{ condition.label }}
                <input :value="row.conditions[condition.key].join(', ')" dir="ltr" :placeholder="condition.example"
                  @change="row.conditions[condition.key] = ($event.target as HTMLInputElement).value.split(/[,،]/).map(value => value.trim()).filter(Boolean)" />
              </label>
            </div>
          </details>
          <button type="button" class="workspace-button" @click="rows.splice(index, 1)">حذف از پیش‌نویس</button>
        </details>
        <div class="workspace-actions">
          <button type="submit" class="workspace-button primary" :disabled="busy || !dirty">ذخیرهٔ پیش‌نویس</button>
          <button type="button" class="workspace-button" :disabled="busy || dirty || !data?.revision" @click="publish">انتشار برای SDK</button>
          <button v-if="data?.active" type="button" class="workspace-button" @click="download">دریافت فایل نسخهٔ فعال</button>
        </div>
      </form>
      <label v-if="!data?.active">انتقال نسخهٔ قبلی از فایل JSON
        <input type="file" accept=".json,application/json" :disabled="busy || dirty" @change="importVersion" />
      </label>
      <p v-if="message" role="status">{{ message }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { numbers } from '~/utils/dashboard'
import { parseGrowthSpec, type GrowthFlag, type GrowthMessage, type GrowthSnapshot, type GrowthSpec, type GrowthTarget } from '~/utils/growthSnapshots'

definePageMeta({ title: 'تنظیمات رشد', alias: ['/growth/messages'] })
const route = useRoute()
const isMessages = computed(() => route.path === '/growth/messages')
const kind = computed(() => isMessages.value ? 'messages' : 'config')
const endpoint = computed(() => `/api/growth/snapshots/${kind.value}`)
const { data, status, error, refresh } = useFetch<{ revision: number; draft?: GrowthSpec; active?: GrowthSnapshot }>(endpoint)
const rows = ref<(GrowthFlag | GrowthMessage)[]>([])
const draftRows = computed(() => data.value?.draft ? 'flags' in data.value.draft ? data.value.draft.flags : data.value.draft.messages : [])
const dirty = computed(() => JSON.stringify(rows.value) !== JSON.stringify(draftRows.value))
const busy = ref(false)
const message = ref('')
const conditions = [
  { key: 'countries', label: 'کد کشورها', example: 'IR, DE' },
  { key: 'languages', label: 'زبان‌ها', example: 'fa, en' },
  { key: 'appVersions', label: 'نسخه‌های اپ', example: '1.2.0, 1.3.0' },
] as const

watch(draftRows, values => { rows.value = JSON.parse(JSON.stringify(values)) as (GrowthFlag | GrowthMessage)[] }, { immediate: true })
watch(kind, () => { message.value = '' })

function timeValue(event: Event) { return (event.target as HTMLInputElement).value.trim() || undefined }
function add() {
  const target: GrowthTarget = { key: '', enabled: false, rollout: 100, salt: crypto.randomUUID(), conditions: { countries: [], languages: [], appVersions: [] } }
  rows.value.push(isMessages.value ? {
    ...target, name: '', title: '', body: '', trigger: 'view_item', goal: 'add_to_cart', kind: 'banner',
    actionLabel: '', href: '/', priority: 50, perSession: 1, maxLifetime: 3, cooldownHours: 24, windowHours: 24,
  } : { ...target, value: true })
}

function changeValue(row: GrowthFlag, type: string) {
  row.value = type === 'boolean' ? true : type === 'number' ? 0 : ''
}

async function mutate(payload: Record<string, unknown>, feedback: string) {
  if (busy.value) return
  busy.value = true
  const destination = endpoint.value
  message.value = ''
  try {
    await $fetch(destination, { method: 'POST', body: { ...payload, revision: data.value?.revision ?? 0 } })
    if (endpoint.value === destination) {
      await refresh()
      message.value = feedback
    }
  } catch (failure) {
    if (endpoint.value === destination) message.value = (failure as { statusCode?: number }).statusCode === 409
      ? 'نسخه در نشست دیگری تغییر کرده یا از قبل منتشر شده است. این صفحه را دوباره باز کن.'
      : 'عملیات انجام نشد. مقدارها و اتصال پروژه را بررسی کن.'
  } finally { busy.value = false }
}

function save() {
  const spec = parseGrowthSpec(kind.value, isMessages.value ? { messages: rows.value } : { flags: rows.value })
  if (!spec) {
    message.value = 'کلیدهای تکراری، مقدارها، رویدادها، بازه‌ها و مسیر مقصد را بررسی کن.'
    return
  }
  void mutate({ action: 'save', spec }, 'پیش‌نویس ذخیره شد.')
}

function publish() {
  if (window.confirm('این پیش‌نویس به‌عنوان نسخهٔ فعال برای SDK منتشر شود؟')) {
    void mutate({ action: 'publish', confirm: 'publish' }, 'نسخهٔ فعال منتشر شد.')
  }
}

function download() {
  if (!data.value?.active) return
  const href = URL.createObjectURL(new Blob([JSON.stringify(data.value.active, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = href
  link.download = `tarantula-${kind.value}-${data.value.active.version}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

async function importVersion(event: Event) {
  const control = event.target as HTMLInputElement
  const file = control.files?.[0]
  control.value = ''
  if (!file || file.size > 251_000 || data.value?.active) return
  try {
    const snapshot = JSON.parse(await file.text()) as Record<string, unknown>
    if (!parseGrowthSpec(kind.value, snapshot)) throw new Error('Invalid growth snapshot')
    if (window.confirm('نسخهٔ این فایل به‌عنوان نسخهٔ فعال ثبت شود؟')) {
      await mutate({ ...snapshot, action: 'import' }, 'نسخهٔ قبلی با همان شماره ثبت شد.')
    }
  } catch { message.value = 'فایل نسخهٔ قبلی معتبر نیست.' }
}
</script>

<style scoped>
summary { cursor: pointer; }
.workspace-panel .inline-field { display: flex; align-items: center; gap: 7px; }
.workspace-panel :is(details, .workspace-fields, details > button) { margin-block-start: 9px; }
</style>
