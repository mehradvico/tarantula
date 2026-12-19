<template>
  <div class="journey">
    <header class="intro">
      <div>
        <h2>مسیر کاربران</h2>
        <p>از صفحهٔ ورود تا خروج یا خطا، به تفکیک نشست</p>
      </div>
      <div class="controls">
        <label v-if="!example" class="period"><CalendarDays :size="17" /> بازه
          <select v-model.number="hours" aria-label="بازهٔ گزارش">
            <option :value="1">۱ ساعت اخیر</option>
            <option :value="6">۶ ساعت اخیر</option>
            <option :value="24">۲۴ ساعت اخیر</option>
            <option :value="168">۷ روز اخیر</option>
            <option :value="720">۳۰ روز اخیر</option>
          </select>
        </label>
        <NuxtLink v-if="example" to="/journey" class="button"><Database :size="16" /> دادهٔ پروژه</NuxtLink>
        <NuxtLink v-else to="/journey?example=1" class="button">مشاهدهٔ نمونه</NuxtLink>
      </div>
    </header>

    <form v-if="!example" class="start-filter card" @submit.prevent="startPage = pageDraft.trim()">
      <label>شروع از صفحه <input v-model="pageDraft" dir="ltr" maxlength="512" placeholder="/store/basket" list="journey-pages" /></label>
      <datalist id="journey-pages"><option v-for="page in knownPages" :key="page" :value="page" /></datalist>
      <button type="submit" class="button">نمایش مسیر</button>
      <button v-if="startPage || pageDraft" type="button" class="button" @click="startPage = pageDraft = ''">پاک‌کردن صفحه</button>
    </form>

    <p v-if="example" class="message demo" role="status">دادهٔ نمونه. ابتدا مسیر صفحهٔ اصلی نمایش داده می‌شود. در بخش صفحهٔ بعد، کالاها، سبد و پرداخت را دنبال کن.</p>
    <p v-if="loading" class="card message" role="status">در حال شمارش نشست‌ها…</p>
    <div v-else-if="error" class="card message state" role="alert">
      <div><h3>گزارش آماده نشد</h3><p>{{ error }}</p></div>
      <button type="button" class="button" @click="load">تلاش دوباره</button>
    </div>
    <div v-else-if="report && !report.sessions" class="card message">
      <h3>{{ startPage ? 'برای این صفحه در بازهٔ انتخابی بازدیدی ثبت نشده' : 'بازدید صفحه‌ای برای این بازه ثبت نشده' }}</h3>
      <p>بازه را تغییر بده یا ثبت بازدید را از بخش نصب SDK بررسی کن.</p>
      <NuxtLink to="/integration" class="button">نصب SDK</NuxtLink>
    </div>

    <template v-else-if="report">
      <div class="card summary">
        <div><span>نشست دارای بازدید</span><strong>{{ nf.format(report.sessions) }}</strong></div>
        <div><span>نشست دارای خطای ثبت‌شده</span><strong>{{ nf.format(report.errorSessions) }} <small>{{ percent(report.errorSessions, report.sessions) }}</small></strong></div>
        <div><span>صفحه‌های ورود در نمودار</span><strong>{{ nf.format(report.entries.length) }}</strong><small v-if="report.otherEntries">{{ nf.format(report.otherEntries) }} نشست از سایر صفحه‌ها</small></div>
      </div>

      <section class="card route-panel" aria-labelledby="graph-title">
        <header class="section-head">
          <div><h3 id="graph-title">جریان بازدید</h3><p>برای تغییر شاخه، روی یکی از مرحله‌های مسیر بزن یا صفحهٔ بعد را انتخاب کن.</p></div>
          <button v-if="selection.length" type="button" class="button" @click="choose(0)">انتخاب صفحهٔ شروع</button>
        </header>
        <ol v-if="trail.length" class="trail" aria-label="مرحله‌های مسیر انتخاب‌شده">
          <li v-for="(node, index) in trail" :key="index">
            <button type="button" :aria-current="index === trail.length - 1 ? 'step' : undefined" @click="choose(index + 1)">
              <span class="step-number">{{ nf.format(index + 1) }}</span>
              <span class="step-text">
                <strong>{{ journeyPageLabel(node.page) }}</strong>
                <bdi dir="ltr">{{ node.page }}</bdi>
              </span>
              <small>{{ nf.format(node.sessions) }} نشست</small>
            </button>
          </li>
        </ol>
      </section>

      <section v-if="selected" class="card details" aria-labelledby="detail-title">
        <header class="section-head">
          <div><h3 id="detail-title" ref="detailTitle" tabindex="-1">در {{ journeyPageLabel(selected.page) }} چه شد؟</h3><p>مرحلهٔ {{ nf.format(trail.length) }} از مسیر انتخاب‌شده</p></div>
          <bdi class="path" dir="ltr">{{ selected.page }}</bdi>
        </header>
        <div class="detail-grid">
          <div>
            <dl class="outcomes">
              <div><dt>ادامه به صفحهٔ بعد</dt><dd>{{ nf.format(selected.continued) }} <span>{{ percent(selected.continued, selected.sessions) }}</span></dd></div>
              <div><dt>آخرین صفحهٔ مشاهده‌شده</dt><dd>{{ nf.format(selected.exited) }} <span>{{ percent(selected.exited, selected.sessions) }}</span></dd></div>
              <div><dt>نشست اخیر با نتیجهٔ نامشخص</dt><dd>{{ nf.format(selected.pending) }} <span>{{ percent(selected.pending, selected.sessions) }}</span></dd></div>
            </dl>
            <p class="footnote">ریزش مشاهده‌شدهٔ این مرحله {{ percent(selected.exited, selected.sessions - selected.pending) }} از نشست‌های تعیین‌تکلیف‌شده است.</p>
          </div>
          <div class="activity">
            <h4><MousePointer2 :size="16" /> تعامل‌های ثبت‌شده</h4>
            <ul v-if="selected.interactions?.length">
              <li v-for="item in selected.interactions" :key="item.name"><span>{{ journeyInteractionLabel(item.name) }}</span><strong>{{ nf.format(item.sessions) }} نشست</strong></li>
            </ul>
            <p v-else>{{ selected.interactions ? 'تعامل قابل گزارش ثبت نشده است.' : 'نسخهٔ API این داده را ارائه نمی‌کند.' }}</p>
            <h4 class="error-heading"><TriangleAlert :size="16" /> خطاهای ثبت‌شده</h4>
            <ul v-if="selected.errors.length">
              <li v-for="item in selected.errors" :key="item.name"><bdi>{{ journeyErrorLabel(item.name) }}</bdi><strong>{{ nf.format(item.sessions) }} نشست</strong></li>
            </ul>
            <p v-else>خطایی در این مرحله ثبت نشده است.</p>
          </div>
        </div>
      </section>

      <section class="card choices" aria-labelledby="choice-title">
        <header class="section-head">
          <div><h3 id="choice-title" ref="choiceTitle" tabindex="-1">{{ selected ? 'بعد به کجا رفتند؟' : 'از کجا وارد شدند؟' }}</h3>
            <p v-if="selected">سهم از نشست‌های همین مرحله</p>
            <p v-else>یک صفحهٔ شروع را انتخاب کن تا ادامهٔ مسیر و تعامل‌ها نمایش داده شوند.</p>
          </div>
        </header>
        <ul v-if="choices.length" class="choice-list">
          <li v-for="node in choices" :key="node.page">
            <button type="button" class="choice" @click="choose(trail.length, node.page)">
              <span class="step-text"><strong>{{ journeyPageLabel(node.page) }}</strong><bdi dir="ltr">{{ node.page }}</bdi></span>
              <span class="share"><strong>{{ nf.format(node.sessions) }} نشست</strong><small>{{ percent(node.sessions, choiceTotal) }}</small></span>
              <ChevronLeft :size="18" aria-hidden="true" />
            </button>
          </li>
        </ul>
        <p v-else-if="selected?.continued" class="other">ادامه ثبت شده و جزئیات آن خارج از عمق نمایش گزارش است.</p>
        <p v-else class="other">صفحهٔ بعدی برای این شاخه ثبت نشده است.</p>
        <p v-if="otherChoices" class="other">{{ nf.format(otherChoices) }} نشست در مسیرهای کم‌تکرار دیگر</p>
      </section>

      <details class="definition">
        <summary>تعریف نشست، ریزش و خطا</summary>
        <p>ورود، اولین بازدید ثبت‌شده در این بازه است. بازدیدهای پیاپی از یک مسیر به یک مرحله تبدیل می‌شوند. نمودار تا پنج مرحله و پنج شاخهٔ پرتکرار در هر مرحله را نشان می‌دهد.</p>
        <p>نشست بدون صفحهٔ بعد، پس از ۳۰ دقیقه بی‌فعالیتی به‌عنوان پایان مشاهده‌شده شمرده می‌شود. در هر مرحله، تکرار یک نوع تعامل یا خطا در همان نشست یک‌بار شمرده می‌شود. خطا فقط از رویدادهای ثبت‌شده به دست می‌آید.</p>
      </details>
    </template>
  </div>
</template>

<script setup lang="ts">
import { CalendarDays, ChevronLeft, Database, MousePointer2, TriangleAlert } from 'lucide-vue-next'
import { journeyExample } from '~/data/journey-example'
import { behaviorError } from '~/utils/behavior'
import { journeyErrorLabel, journeyInteractionLabel, journeyPageLabel, type JourneyReport, type JourneyStep } from '~/utils/journey'

definePageMeta({ title: 'مسیر کاربران', alias: '/analytics/paths' })

const route = useRoute()
const example = computed(() => route.query.example === '1')
const routeHours = computed(() => Number(route.query.hours))
const hours = ref([1, 6, 24, 168, 720].includes(routeHours.value) ? routeHours.value : 24)
const startPage = ref(typeof route.query.start === 'string' ? route.query.start : '')
const pageDraft = ref(startPage.value)
const knownPages = shallowRef<string[]>([])
const report = shallowRef<JourneyReport>()
const loading = ref(false)
const error = ref('')
const selection = ref<string[]>([])
const choiceTitle = ref<HTMLElement>()
const detailTitle = ref<HTMLElement>()
const nf = new Intl.NumberFormat('fa-IR')
const ratio = new Intl.NumberFormat('fa-IR', { style: 'percent', maximumFractionDigits: 1 })
const percent = (part: number, total: number) => total ? ratio.format(part / total) : '—'
let abort: AbortController | undefined

const trail = computed(() => {
  let options = report.value?.entries ?? []
  const path: JourneyStep[] = []
  for (const page of selection.value) {
    const node = options.find(item => item.page === page)
    if (!node) break
    path.push(node)
    options = node.next
  }
  return path
})
const selected = computed(() => trail.value.at(-1))
const choices = computed(() => selected.value?.next ?? report.value?.entries ?? [])
const choiceTotal = computed(() => selected.value?.sessions ?? report.value?.sessions ?? 0)
const otherChoices = computed(() => selected.value?.otherNext ?? report.value?.otherEntries ?? 0)

async function choose(index: number, page?: string) {
  const parent = selection.value.slice(0, index)
  selection.value = page ? [...parent, page] : parent
  await nextTick()
  const heading = selection.value.length ? detailTitle.value : choiceTitle.value
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'center' })
}

function show(data: JourneyReport) {
  report.value = data
  selection.value = data.entries[0] ? [data.entries[0].page] : []
  if (!startPage.value) {
    const pages = new Set<string>()
    function collect(nodes: JourneyStep[]) {
      for (const node of nodes) { pages.add(node.page); collect(node.next) }
    }
    collect(data.entries)
    knownPages.value = [...pages].sort()
  }
}

async function load() {
  abort?.abort()
  error.value = ''
  if (example.value) {
    loading.value = false
    show(journeyExample)
    return
  }

  const request = new AbortController()
  abort = request
  loading.value = true
  try {
    const data = await $fetch<JourneyReport>('/api/analytics/flow', { query: { hours: hours.value, start: startPage.value || undefined }, signal: request.signal })
    if (!request.signal.aborted) show(data)
  } catch (failure) {
    if (request.signal.aborted) return
    const code = (failure as { statusMessage?: string; data?: { statusMessage?: string } }).data?.statusMessage
    error.value = code === 'journey_event_limit'
      ? 'تعداد رویدادهای این بازه از سقف گزارش بیشتر است.' + (hours.value > 1 ? ' بازهٔ کوتاه‌تری انتخاب کن.' : '')
      : code === 'invalid_start_page' ? 'مسیر صفحه باید با / شروع شود و فقط مسیر را داشته باشد.'
        : behaviorError(failure)
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}

onMounted(load)
watch([hours, example, startPage], load)
onBeforeUnmount(() => abort?.abort())
</script>

<style scoped>
.start-filter { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; padding: 12px; }
.start-filter label { display: grid; gap: 4px; min-inline-size: 0; color: var(--label-2); }
.start-filter input { min-block-size: 44px; min-inline-size: 0; padding-inline: 8px; border: 1px solid var(--separator-soft); border-radius: var(--r-md); color: var(--label); background: var(--surface-3); }
.journey { max-inline-size: 1380px; margin-inline: auto; display: grid; gap: 16px; }
.intro, .controls, .period, .button, .state { display: flex; align-items: center; gap: 10px; }
.intro, .state { justify-content: space-between; }
.intro, .controls { flex-wrap: wrap; }
.intro h2 { font-size: var(--t-large-title); margin-block-end: 6px; }
p, .period, .node-data, .footnote { color: var(--label-2); font-size: var(--t-footnote); line-height: 1.65; }
.intro p { font-size: var(--t-subhead); }
.button, select { min-block-size: var(--target); border-radius: var(--r-sm); border: 1px solid var(--separator); padding: 6px 12px; color: var(--label); background: var(--surface-2); font: inherit; font-size: var(--t-footnote); }
.button:hover { color: var(--tint-text); background: var(--surface-3); }
.message { padding: 14px 18px; }
.message h3 { margin-block-end: 5px; }
.message > .button { display: inline-flex; margin-block-start: 10px; }
.demo { color: var(--tint-text); background: var(--tint-fill); border-inline-start: 3px solid var(--tint); border-radius: var(--r-sm); }
.summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
.summary div { display: grid; gap: 6px; padding: 14px 18px; border-inline-end: 1px solid var(--separator-soft); }
.summary div:last-child { border-inline-end: 0; }
.summary span, .summary small { font-size: var(--t-footnote); color: var(--label-2); }
.summary strong { font-size: var(--t-title-1); font-variant-numeric: tabular-nums; }
.section-head { padding: 15px 18px; border-block-end: 1px solid var(--separator-soft); }
.section-head h3 { margin-block-end: 4px; font-size: var(--t-headline); }
.route-panel, .details, .choices { min-inline-size: 0; }
.section-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.trail, .choice-list, .outcomes, .activity ul { margin: 0; padding: 0; list-style: none; }
.trail { display: flex; gap: 8px; flex-wrap: wrap; padding: 12px 15px; }
.trail li { min-inline-size: 0; flex: 1 1 145px; }
.trail button, .choice { background: var(--surface-2); border: 1px solid var(--separator); display: flex; align-items: center; gap: 8px; padding: 9px 10px; border-radius: var(--r-sm); text-align: start; inline-size: 100%; }
.trail button:hover, .choice:hover { border-color: var(--tint-text); }
.trail button[aria-current] { background: var(--tint-fill); border-color: var(--tint-text); }
.step-number { flex-shrink: 0; inline-size: 25px; aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%; background: var(--surface-3); color: var(--tint-text); font-size: .79rem; }
.step-text { display: grid; min-inline-size: 0; gap: 4px; flex: 1; }
.step-text strong { overflow-wrap: anywhere; font-size: .86rem; }
bdi { overflow-wrap: anywhere; }
.step-text bdi, .trail small, .choice small, .path { font-size: .74rem; color: var(--label-2); }
.trail small { white-space: nowrap; }
.choice-list { display: grid; gap: 7px; padding: 10px 15px; }
.choice { background: transparent; padding: 10px 12px; }
.share { display: grid; gap: 2px; min-inline-size: max-content; text-align: end; font-size: .79rem; }
.choice svg { color: var(--tint-text); flex-shrink: 0; }
.other { padding: 8px 15px 13px; }
.detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 24px; padding: 14px 18px; }
.outcomes div, .activity li { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding-block: 9px; border-block-end: 1px solid var(--separator-soft); font-size: var(--t-footnote); }
.outcomes dd { margin: 0; white-space: nowrap; font-weight: 800; }
.outcomes dd span { margin-inline-start: 8px; color: var(--label-2); font-weight: 500; }
.footnote, .activity p { margin-block-start: 6px; }
.activity h4 { display: flex; align-items: center; gap: 6px; margin: 0; font-size: .87rem; }
.activity h4 svg { color: var(--tint-text); }
.activity .error-heading { margin-block-start: 14px; }
.definition { padding: 0 8px; }
.definition summary { cursor: pointer; min-block-size: var(--target); padding-block: 10px; font-size: var(--t-footnote); }
@media (max-width: 700px) {
  .intro h2 { font-size: var(--t-title-1); }
  .summary div { padding: 10px; }
  .summary strong { font-size: var(--t-title-3); }
  .detail-grid { grid-template-columns: 1fr; gap: 16px; }
}
</style>
