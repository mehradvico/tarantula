<template>
  <div class="studio">
    <header class="studio-title">
      <div>
        <h2>مرکز تحلیل داده</h2>
        <p>گزارش آماده را باز کن، منبع عددها را ببین یا یک پرسش جدید بساز.</p>
      </div>
      <NuxtLink class="studio-button primary" to="/explore"><Search :size="17" /> کاوش داده‌ها</NuxtLink>
    </header>

    <nav class="studio-tabs" aria-label="بخش‌های تحلیل داده">
      <NuxtLink v-for="tab in tabs" :key="tab.key" :to="tab.key === 'library' ? '/connections' : { path: '/connections', query: { view: tab.key } }"
        :aria-current="view === tab.key ? 'page' : undefined">{{ tab.label }}</NuxtLink>
    </nav>

    <template v-if="view === 'library'">
      <section class="library" aria-label="گزارش‌های آماده">
        <NuxtLink v-for="item in reports" :key="item.to" :to="item.to" class="card studio-card report-card">
          <component :is="item.icon" :size="21" aria-hidden="true" />
          <div><h3>{{ item.title }}</h3><p>{{ item.detail }}</p></div>
          <ChevronLeft :size="18" aria-hidden="true" />
        </NuxtLink>
      </section>
      <section class="card studio-card" aria-labelledby="questions-title">
        <h3 id="questions-title">پرسش‌های ذخیره‌شده</h3>
        <ul v-if="saved.length" class="resource-list">
          <li v-for="question in saved" :key="question.id">
            <NuxtLink :to="{ path: '/explore', query: { question: question.id } }">{{ question.name }}</NuxtLink>
            <span>{{ SOURCES[question.analysis.source].label }}</span>
          </li>
        </ul>
        <p v-else>{{ storageFailed ? 'خواندن پرسش‌های ذخیره‌شده ممکن نبود.' : 'پرسش‌هایی که در کاوش ذخیره می‌کنی، در همین مرورگر اینجا دیده می‌شوند.' }}</p>
      </section>
    </template>

    <template v-else-if="view === 'catalog'">
      <section class="card studio-card" aria-labelledby="catalog-title">
        <h3 id="catalog-title">منابع قابل کاوش</h3>
        <details v-for="(source, id) in SOURCES" :key="id" class="catalog-row">
          <summary>{{ source.label }}</summary>
          <p>{{ source.description }}</p>
          <p>{{ source.fields.map(field => field.label).join('، ') }}</p>
          <NuxtLink class="studio-button" :to="{ path: '/explore', query: { source: id } }">باز کردن داده</NuxtLink>
        </details>
      </section>
      <section class="card studio-card" aria-labelledby="glossary-title">
        <h3 id="glossary-title">واژه‌نامهٔ شاخص‌ها</h3>
        <dl class="glossary">
          <div><dt>نشست</dt><dd>مجموعهٔ بازدیدها و تعامل‌هایی که با یک شناسهٔ نشست ثبت شده‌اند.</dd></div>
          <div><dt>ریزش مشاهده‌شده</dt><dd>سهم نشست‌های تعیین‌تکلیف‌شده‌ای که صفحهٔ بعدی برایشان ثبت نشده است.</dd></div>
          <div><dt>فروش ناخالص</dt><dd>مبلغ سفارش و رزرو ثبت‌شده، قبل از محاسبهٔ سود و تعدیل‌های مالی.</dd></div>
          <div><dt>UTM</dt><dd>برچسب‌های داخل لینک برای تشخیص منبع، کانال و کمپین بازدید.</dd></div>
        </dl>
      </section>
    </template>

    <section v-else-if="view === 'lineage'" class="card studio-card" aria-labelledby="lineage-title">
      <header class="studio-title">
        <div><h3 id="lineage-title">گراف وابستگی گزارش‌ها</h3><p>از منبع داده تا عددی که در داشبورد می‌بینی. برای جزئیات روی هر مورد بزن.</p></div>
        <label>گزارش
          <select v-model="flowKey" class="studio-input">
            <option v-for="(flow, key) in REPORT_FLOWS" :key="key" :value="key">{{ flow.title }}</option>
          </select>
        </label>
      </header>
      <ol class="lineage" aria-label="مراحل تشکیل گزارش">
        <li v-for="(stage, stageIndex) in REPORT_FLOWS[flowKey].stages" :key="stage.kind">
          <h4>{{ stage.kind }}</h4>
          <button v-for="(node, nodeIndex) in stage.nodes" :key="node.label" type="button" class="studio-node"
            :aria-pressed="selection[0] === stageIndex && selection[1] === nodeIndex" @click="selection = [stageIndex, nodeIndex]">{{ node.label }}</button>
          <ChevronLeft v-if="stageIndex < REPORT_FLOWS[flowKey].stages.length - 1" class="edge" :size="16" aria-hidden="true" />
        </li>
      </ol>
      <div v-if="current" class="node-detail">
        <strong>{{ current.label }}</strong>
        <p>{{ current.detail }}</p>
        <code v-if="current.technical" dir="ltr">{{ current.technical }}</code>
        <NuxtLink v-if="current.link" :to="current.link" class="studio-button">باز کردن گزارش</NuxtLink>
      </div>
      <p>این نقشه وابستگی گزارش‌های داخلی این نسخه را نشان می‌دهد.</p>
    </section>

    <BusinessSqlPanel v-else-if="view === 'sql'" />

    <section v-else class="card studio-card" aria-labelledby="connection-title">
      <header class="studio-title">
        <div><h3 id="connection-title">سلامت اتصال‌ها</h3><p>وضعیت API، اتصال پاستیل و خواندن هر گزارش رویداد را ببین.</p></div>
        <button type="button" class="studio-button primary" :disabled="checking" @click="checkConnections"><RefreshCw :size="16" /> {{ checking ? 'در حال بررسی' : 'بررسی دوباره' }}</button>
      </header>
      <ul class="resource-list" aria-live="polite">
        <li v-for="item in connections" :key="item.key">
          <div><strong>{{ item.label }}</strong><p>{{ item.hint }}</p></div>
          <span class="connection-state" :data-state="status?.[item.key]">{{ status ? connectionLabels[status[item.key]] : checking ? 'در حال بررسی' : 'بررسی نشده' }}</span>
        </li>
      </ul>
      <p v-if="connectionError" role="alert">بررسی اتصال انجام نشد. کنسول را دوباره بارگذاری کن.</p>
    </section>

    <section class="card studio-card metabase">
      <div><h3>ابزار پیشرفتهٔ متابیس</h3><p>ویرایشگر SQL، داشبوردهای تیمی، تبدیل داده و ابزارهای نسخهٔ متابیس در سرویس متصل در دسترس‌اند.</p></div>
      <a v-if="metabase" :href="metabase" rel="noopener noreferrer" target="_blank" class="studio-button">
        باز کردن متابیس <ExternalLink :size="16" />
      </a>
      <p v-else>متابیس برای این کنسول تنظیم نشده است.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ChevronLeft, ExternalLink, LayoutDashboard, Link2, RefreshCw, Route, Search, Store, Users } from 'lucide-vue-next'
import { REPORT_FLOWS } from '~/data/report-lineage'
import { SOURCES } from '~/utils/analysis'
import { readSavedQuestions, type SavedQuestion } from '~/utils/savedQuestions'

definePageMeta({ title: 'هوش تجاری' })
const config = useRuntimeConfig()
const route = useRoute()
const tabs = [
  { key: 'library', label: 'کتابخانهٔ گزارش‌ها' }, { key: 'catalog', label: 'منابع و واژه‌نامه' },
  { key: 'lineage', label: 'گراف وابستگی' }, { key: 'sql', label: 'گزارش SQL' }, { key: 'health', label: 'سلامت اتصال‌ها' },
] as const
const view = computed(() => tabs.find(tab => tab.key === route.query.view)?.key ?? 'library')
const reports = [
  { title: 'نمای کلی پاستیل', detail: 'رفتار، تبدیل خرید و فروش', to: '/', icon: LayoutDashboard },
  { title: 'مسیر کاربران', detail: 'صفحه‌های بعد، تعامل، ریزش و خطا', to: '/journey', icon: Route },
  { title: 'فهرست Vendor', detail: 'شهر، فروش و موارد نیازمند توجه', to: '/vendors', icon: Store },
  { title: 'گزارش User', detail: 'ثبت‌نام، منبع ورود و الگوی خرید', to: '/users', icon: Users },
  { title: 'ساخت لینک UTM', detail: 'آماده‌سازی لینک انتشار کمپین', to: '/campaigns', icon: Link2 },
]
const flowKey = ref<keyof typeof REPORT_FLOWS>('behavior')
const selection = ref<[number, number]>([0, 0])
watch(flowKey, () => { selection.value = [0, 0] })
const current = computed(() => REPORT_FLOWS[flowKey.value].stages[selection.value[0]]?.nodes[selection.value[1]])
const saved = ref<SavedQuestion[]>([])
const storageFailed = ref(false)

const metabase = computed(() => {
  try {
    const url = new URL(String(config.public.metabaseUrl))
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) return url.href
  } catch {
    // A missing installation leaves the local tools available.
  }
  return ''
})

const connections = [
  { key: 'api', label: 'API تارانتولا', hint: 'دسترسی کنسول به سرویس گزارش‌گیری' },
  { key: 'business', label: 'دادهٔ پاستیل', hint: 'اتصال فقط‌خواندنی برای Vendor، User و فروش' },
  { key: 'events', label: 'رویدادهای بازدید', hint: 'خواندن مسیر کاربران از ClickHouse' },
  { key: 'commerce', label: 'خرید و رزرو', hint: 'خواندن قیف‌ها و خطاهای پرداخت از ClickHouse' },
] as const
const connectionLabels = {
  ready: 'آمادهٔ خواندن', unavailable: 'پاسخ نداد', not_connected: 'تنظیم نشده',
  unauthorized: 'کلید خواندن پذیرفته نشد', not_supported: 'در نسخهٔ متصل موجود نیست', read_failed: 'خواندن منبع ناموفق بود',
  invalid_response: 'پاسخ API نامعتبر است', range_limited: 'بازه از سقف گزارش بزرگ‌تر است',
}
type ConnectionKey = typeof connections[number]['key']
const status = shallowRef<Record<ConnectionKey, keyof typeof connectionLabels>>()
const checking = ref(false)
const connectionError = ref(false)

async function checkConnections() {
  checking.value = true
  connectionError.value = false
  try {
    status.value = await $fetch<Record<ConnectionKey, keyof typeof connectionLabels>>('/api/connections')
  } catch {
    status.value = undefined
    connectionError.value = true
  } finally {
    checking.value = false
  }
}

function loadView() {
  if (view.value === 'health' && !status.value && !checking.value) void checkConnections()
  if (view.value === 'library') {
    try {
      saved.value = readSavedQuestions()
      storageFailed.value = false
    } catch {
      saved.value = []
      storageFailed.value = true
    }
  }
}

onMounted(loadView)
watch(view, loadView)
</script>

<style>
.studio { display: grid; gap: 18px; max-inline-size: 1300px; margin-inline: auto; min-inline-size: 0; }
.studio-title, .studio-actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.studio-title { justify-content: space-between; }
.studio h2 { font-size: clamp(1.7rem, 3vw, 2.2rem); margin-block-end: 6px; }
.studio h3 { font-size: 1.03rem; }
.studio p, .studio dd { color: var(--label-2); font-size: .83rem; line-height: 1.65; }
.studio h3 + p { margin-block-start: 4px; }
.studio-tabs { display: flex; gap: 4px; flex-wrap: wrap; border-block-end: 1px solid var(--separator); }
.studio-tabs a, .studio-button, .studio-input { display: inline-flex; align-items: center; gap: 7px; min-height: var(--target); padding: 6px 11px; font-size: .84rem; }
.studio-tabs a { border-block-end: 3px solid transparent; color: var(--label-2); }
.studio-tabs a[aria-current='page'] { border-color: var(--tint); color: var(--label); }
.studio-button, .studio-input { border: 1px solid var(--separator); border-radius: 9px; color: var(--label); background: var(--surface-2); }
.studio-button:hover { border-color: var(--tint-text); }
.studio-button.primary { color: var(--on-tint); background: var(--tint); font-weight: 800; border-color: transparent; }
.studio-button:disabled { opacity: .58; cursor: default; }
.studio-card { display: grid; gap: 10px; padding: 16px; min-inline-size: 0; border-radius: 14px; }
.studio .library { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: 10px; }
.studio .report-card { grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; }
.studio .report-card:hover { border-color: var(--tint-text); }
.studio .report-card svg, .studio .edge { color: var(--tint-text); }
.studio .resource-list, .studio .lineage { padding: 0; margin: 0; list-style: none; }
.studio .resource-list li { display: flex; justify-content: space-between; gap: 10px; align-items: center; padding: 10px 0; border-block-end: 1px solid var(--separator-soft); }
.studio .resource-list li span { color: var(--label-2); font-size: .82rem; text-align: end; }
.studio .resource-list a { display: inline-flex; align-items: center; min-height: 44px; color: var(--tint-text); }
.studio .catalog-row { padding-block: 4px; border-block-end: 1px solid var(--separator-soft); }
.studio .catalog-row summary { display: list-item; padding: 10px 0; cursor: pointer; min-height: 44px; }
.studio .catalog-row p { margin-block: 5px 8px; }
.studio .glossary { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 225px), 1fr)); gap: 12px; margin: 0; }
.studio dt { font-weight: 800; font-size: .88rem; }
.studio dd { margin: 4px 0 0; }
.studio .lineage { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 20px; }
.studio .lineage li { position: relative; display: grid; gap: 8px; align-content: start; min-inline-size: 0; }
.studio .lineage h4 { margin: 0; color: var(--label-2); font-size: .77rem; }
.studio .edge { position: absolute; inset-inline-end: -18px; inset-block-start: 38px; }
.studio .studio-node { text-align: start; min-height: var(--target); padding: 8px; border: 1px solid var(--separator); border-radius: 9px; background: var(--surface-2); font-size: .82rem; }
.studio .studio-node[aria-pressed='true'] { background: var(--tint-fill); color: var(--tint-text); border-color: var(--tint-text); }
.studio .node-detail { display: grid; justify-items: start; gap: 7px; padding: 12px; border-block-start: 1px solid var(--separator-soft); }
.studio .node-detail code { max-inline-size: 100%; overflow-wrap: anywhere; color: var(--label-2); }
.studio .resource-list .connection-state[data-state='ready'] { color: #75e3b7; }
.studio .resource-list .connection-state[data-state='unavailable'], .studio .resource-list .connection-state[data-state='read_failed'] { color: #ff9a87; }
.studio .metabase { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
@media (max-width: 720px) {
  .studio .lineage { grid-template-columns: minmax(0, 1fr); gap: 25px; }
  .studio .edge { inset: auto 12px -21px auto; transform: rotate(-90deg); }
}
</style>
