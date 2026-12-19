<template>
  <div class="workspace">
    <header class="intro">
      <div>
        <h2>کاوش داده‌ها</h2>
        <p>با انتخاب منبع، نتیجه باز می‌شود. برای محدود کردن نتیجه می‌توانی فیلتر یا گروه‌بندی اضافه کنی.</p>
      </div>
      <label v-if="saved.length" class="saved">
        پرسش‌های ذخیره‌شده در این مرورگر
        <select :value="selectedQuestion" @change="openQuestion">
          <option value="">انتخاب پرسش</option>
          <option v-for="question in saved" :key="question.id" :value="question.id">{{ question.name }}</option>
        </select>
      </label>
    </header>

    <SampleNotice v-if="example" />
    <div class="work-grid">
      <form class="card builder" aria-label="ساخت پرسش" @submit.prevent="apply">
        <section>
          <h3><Database :size="17" /> منبع داده</h3>
          <select :value="draft.source" aria-label="منبع داده" @change="changeSource">
            <option v-for="(item, key) in SOURCES" :key="key" :value="key">{{ item.label }}</option>
          </select>
          <p>{{ source.description }}</p>
        </section>

        <section>
          <h3><FilterIcon :size="17" /> فیلترها</h3>
          <div v-for="(filter, index) in draft.filters" :key="index" class="filter">
            <div class="filter-head">
              <select v-model="filter.field" :aria-label="`ستون فیلتر ${index + 1}`" @change="filter.value = ''">
                <option v-for="field in source.fields" :key="field.key" :value="field.key">{{ field.label }}</option>
              </select>
              <button type="button" class="control icon" :aria-label="`حذف فیلتر ${index + 1}`" @click="draft.filters.splice(index, 1)"><X :size="16" /></button>
            </div>
            <input v-model.trim="filter.value" :aria-label="`مقدار فیلتر ${index + 1}`" :placeholder="exact(filter.field) ? 'برابر با…' : 'شامل…'" />
          </div>
          <button type="button" class="control subtle" @click="addFilter"><Plus :size="16" /> افزودن فیلتر</button>
        </section>

        <section>
          <h3><Layers :size="17" /> خلاصه‌سازی</h3>
          <label>گروه‌بندی
            <select v-model="draft.group" @change="draft.metric = 'row-count'">
              <option value="">نمایش ردیف‌ها</option>
              <option v-for="field in dimensions" :key="field.key" :value="field.key">{{ field.label }}</option>
            </select>
          </label>
          <label v-if="draft.group">شاخص
            <select v-model="draft.metric">
              <option value="row-count">تعداد ردیف</option>
              <option v-for="field in metrics" :key="field.key" :value="field.key">مجموع {{ field.label }}</option>
            </select>
          </label>
        </section>
        <button type="submit" class="control primary"><Play :size="16" /> نمایش نتیجه</button>
      </form>

      <section class="card results" aria-labelledby="results-heading">
        <header class="results-head">
          <div>
            <h3 id="results-heading">{{ activeSource.label }}</h3>
            <p v-if="state === 'ready'" aria-live="polite">{{ nf.format(result.filtered.length) }} ردیف<span v-if="active.group">، {{ nf.format(result.groups.length) }} گروه</span></p>
          </div>
          <div class="actions">
            <button type="button" class="control" :disabled="example && state !== 'ready'" @click="showSave = !showSave"><Bookmark :size="16" /> ذخیره پرسش</button>
            <NuxtLink to="/reports" class="control">گزارش‌های تیم</NuxtLink>
            <button type="button" class="control" :disabled="!result.filtered.length" @click="download"><Download :size="16" /> CSV</button>
          </div>
        </header>
        <form v-if="showSave" class="save-form" @submit.prevent="saveQuestion">
          <label>نام پرسش <input v-model.trim="questionName" required maxlength="80" /></label>
          <label v-if="!example" class="checkbox-label"><input v-model="pinned" type="checkbox" /> نمایش در داشبورد تیم</label>
          <button v-if="!example" type="button" :disabled="!questionName || saving" class="control primary" @click="saveForTeam">ذخیره برای تیم</button>
          <button type="submit" :disabled="!questionName || state !== 'ready'" class="control">ذخیره در این مرورگر</button>
          <button v-if="selectedQuestion" type="button" class="control" @click="removeQuestion">حذف پرسش ذخیره‌شده</button>
        </form>
        <p v-if="notice" class="result-note" role="status">{{ notice }}</p>
        <p v-if="dirty && state === 'ready'" class="result-note">برای دیدن تغییرات پرسش، «نمایش نتیجه» را بزن.</p>
        <BusinessState v-if="state !== 'ready'" :state="state" sample class="data-state" @retry="load" />
        <template v-else>
          <div v-if="active.group" class="view-switch" role="group" aria-label="نوع نمایش">
            <button type="button" class="control" :aria-pressed="active.view === 'table'" @click="setView('table')"><Table2 :size="16" /> جدول</button>
            <button type="button" class="control" :aria-pressed="active.view === 'chart'" @click="setView('chart')"><BarChart3 :size="16" /> نمودار</button>
            <button type="button" class="control" :aria-pressed="active.view === 'line'" @click="setView('line')">خطی</button>
            <button type="button" class="control" :aria-pressed="active.view === 'pie'" @click="setView('pie')">حلقه‌ای</button>
          </div>
          <div v-if="active.group && active.view === 'chart' && result.groups.length" class="chart">
            <p>برای دیدن ردیف‌های هر گروه، روی میلهٔ آن بزن.</p>
            <button v-for="group in chartGroups" :key="group.key ?? undefined" class="chart-row" type="button" @click="openGroup(group)">
              <span>{{ group.key ?? 'نامشخص' }}</span>
              <span class="track"><i :style="{ inlineSize: `${Math.abs(group.value ?? 0) / chartMax * 100}%` }" /></span>
              <strong>{{ metricValue(group.value) }}</strong>
            </button>
            <p v-if="result.groups.length > chartGroups.length">۲۵ گروه در نمودار نمایش داده شده‌اند. جدول شامل همهٔ گروه‌هاست.</p>
          </div>
          <TeamReportChart v-else-if="active.group && (active.view === 'line' || active.view === 'pie') && chartGroups.length"
            :groups="active.view === 'line' && active.group === 'day' ? orderedGroups : chartGroups" :label="metricField.label" :view="active.view" />
          <AnalysisTable v-else :key="`${active.source}-${active.group}`" :rows="tableRows" :fields="tableFields" drill @detail="openDetail" />
        </template>
      </section>
    </div>

    <dialog ref="dialog" class="card detail-dialog" aria-labelledby="detail-title" @click.self="dialog?.close()">
      <div class="detail-body">
        <header class="results-head">
          <h3 id="detail-title">{{ detailTitle }}</h3>
          <button type="button" class="control icon" aria-label="بستن جزئیات" autofocus @click="dialog?.close()"><X :size="20" /></button>
        </header>
        <AnalysisTable v-if="detailGroup" :rows="detailGroup" :fields="activeSource.fields" />
        <dl v-else-if="detailRow">
          <div v-for="field in activeSource.fields" :key="field.key">
            <dt>{{ field.label }}</dt>
            <dd>{{ displayValue(detailRow[field.key], field) }}</dd>
          </div>
        </dl>
      </div>
    </dialog>
  </div>
</template>

<script setup lang="ts">
import { BarChart3, Bookmark, Database, Download, Filter as FilterIcon, Layers, Play, Plus, Table2, X } from 'lucide-vue-next'
import { businessFailure, type BusinessState } from '~/composables/useBusiness'
import { usersExample, vendorExample } from '~/data/business-example'
import { dashboardBehaviorSample, dashboardSalesSample } from '~/data/dashboard-sample'
import { fetchAnalysisData, isSource, newAnalysis, runAnalysis, sourceRows, SOURCES, toCsv, type Analysis, type AnalysisData, type AnalysisRow, type Field } from '~/utils/analysis'
import { questionStorageKey, readSavedQuestions, type SavedQuestion } from '~/utils/savedQuestions'
import type { SavedReport } from '~/utils/teamReports'

definePageMeta({ title: 'کاوش داده‌ها', alias: ['/reports/explore'] })

const route = useRoute()
const router = useRouter()
const example = computed(() => route.query.example === '1')
const nf = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })

function fromRoute(): Analysis {
  const analysis = newAnalysis(isSource(route.query.source) ? route.query.source : undefined)
  const { field, value } = route.query
  if (typeof value === 'string' && typeof field === 'string' && SOURCES[analysis.source].fields.some(item => item.key === field)) {
    analysis.filters.push({ field, value })
  }
  if (analysis.source === 'vendors' && typeof route.query.kind === 'string') {
    analysis.filters.push({ field: 'kind', value: route.query.kind })
  }
  return analysis
}

const draft = ref(fromRoute())
const active = ref(fromRoute())
const source = computed(() => SOURCES[draft.value.source])
const activeSource = computed(() => SOURCES[active.value.source])
const dimensions = computed(() => source.value.fields.filter(field => !field.numeric))
const metrics = computed(() => source.value.fields.filter(field => field.numeric && field.key !== 'rating'))
const dirty = computed(() => JSON.stringify(draft.value) !== JSON.stringify(active.value))
const saved = ref<SavedQuestion[]>([])
const selectedQuestion = ref('')
const showSave = ref(false)
const questionName = ref('')
const notice = ref('')
const state = ref<BusinessState>('loading')
const data = shallowRef<AnalysisData>({})
const teamReport = shallowRef<SavedReport>()
const pinned = ref(false)
const saving = ref(false)
let request = 0
let selection = 0
let pending: AbortController | undefined

const rows = computed(() => sourceRows(active.value.source, example.value
  ? { users: usersExample, vendors: vendorExample, sales: dashboardSalesSample, events: dashboardBehaviorSample }
  : data.value))
const result = computed(() => runAnalysis(state.value === 'ready' ? rows.value : [], active.value))
const groupField = computed(() => activeSource.value.fields.find(field => field.key === active.value.group))
const metricField = computed<Field>(() => {
  const field = activeSource.value.fields.find(field => field.key === active.value.metric)
  return { key: 'value', label: field ? `مجموع ${field.label}` : 'تعداد ردیف', numeric: true, suffix: field?.suffix }
})
const tableFields = computed(() => groupField.value
  ? [{ key: 'group', label: groupField.value.label }, metricField.value]
  : activeSource.value.fields)
const tableRows = computed(() => groupField.value
  ? result.value.groups.map(group => ({ group: group.key, value: group.value }))
  : result.value.filtered)
const orderedGroups = computed(() => {
  const groups = [...result.value.groups]
  if (active.value.group === 'day') groups.sort((a, b) => String(a.key).localeCompare(String(b.key)))
  else groups.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity))
  return groups
})
const chartGroups = computed(() => active.value.group === 'day' ? orderedGroups.value.slice(-25) : orderedGroups.value.slice(0, 25))
const chartMax = computed(() => Math.max(1, ...chartGroups.value.map(group => Math.abs(group.value ?? 0))))

async function load() {
  const current = ++request
  pending?.abort()
  if (example.value) {
    state.value = 'ready'
    return
  }
  const task = new AbortController()
  pending = task
  const section = activeSource.value.section
  state.value = 'loading'
  try {
    if (!data.value[section]) {
      const report = await fetchAnalysisData(active.value.source, task.signal)
      if (current === request) data.value = { ...data.value, ...report }
    }
    if (current === request) state.value = 'ready'
  } catch (error) {
    if (current !== request) return
    state.value = businessFailure(error)
  }
}

function setQuestion(analysis: Analysis) {
  draft.value = copy(analysis)
  active.value = copy(analysis)
  void load()
}

function changeSource(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (!isSource(value)) return
  void router.replace({ query: { source: value, example: example.value ? '1' : undefined } })
}

function addFilter() {
  const field = source.value.fields[0]
  if (field) draft.value.filters.push({ field: field.key, value: '' })
}

function exact(key: string) {
  return key === 'id' || source.value.fields.some(field => field.key === key && field.numeric)
}

function copy(analysis: Analysis): Analysis {
  return { ...analysis, filters: analysis.filters.map(filter => ({ ...filter })) }
}

function apply() {
  notice.value = ''
  active.value = copy(draft.value)
  void load()
}

function setView(view: Analysis['view']) {
  active.value.view = view
  if (draft.value.source === active.value.source) draft.value.view = view
}

function persist(questions: SavedQuestion[]) {
  try {
    localStorage.setItem(questionStorageKey, JSON.stringify(questions))
    saved.value = questions
    return true
  } catch {
    notice.value = 'مرورگر اجازهٔ ذخیرهٔ پرسش را نداد.'
    return false
  }
}

function saveQuestion() {
  if (!questionName.value || state.value !== 'ready') return
  const id = selectedQuestion.value || String(Date.now())
  const question = { id, name: questionName.value, analysis: copy(active.value) }
  const next = saved.value.some(item => item.id === id)
    ? saved.value.map(item => item.id === id ? question : item)
    : [...saved.value, question]
  if (!persist(next)) return
  selectedQuestion.value = id
  showSave.value = false
  notice.value = 'پرسشِ نمایش‌داده‌شده در این مرورگر ذخیره شد.'
}

function selectSavedQuestion(id: string) {
  selectedQuestion.value = id
  const question = saved.value.find(item => item.id === selectedQuestion.value)
  questionName.value = question?.name ?? ''
  notice.value = ''
  if (question) setQuestion(question.analysis)
}
function openQuestion(event: Event) {
  selectSavedQuestion((event.target as HTMLSelectElement).value)
}

function removeQuestion() {
  if (!persist(saved.value.filter(item => item.id !== selectedQuestion.value))) return
  selectedQuestion.value = ''
  questionName.value = ''
  showSave.value = false
  notice.value = 'پرسش ذخیره‌شده حذف شد.'
}

async function saveForTeam() {
  if (example.value || saving.value || !questionName.value) return
  saving.value = true
  try {
    const report = await $fetch<SavedReport>('/api/team-reports', { method: 'POST', body: {
      action: 'save', id: teamReport.value?.id, revision: teamReport.value?.revision ?? 0,
      name: questionName.value, analysis: active.value, pinned: pinned.value,
    } })
    teamReport.value = report
    showSave.value = false
    notice.value = 'گزارش برای تیم ذخیره شد.'
  } catch (error) {
    notice.value = (error as { statusCode?: number }).statusCode === 409
      ? 'گزارش در نشست دیگری تغییر کرده است. آن را از فهرست گزارش‌ها دوباره باز کن.'
      : 'ذخیرهٔ گزارش تیم ممکن نبود.'
  } finally { saving.value = false }
}

async function loadSelection() {
  const current = ++selection
  teamReport.value = undefined
  pinned.value = false
  selectedQuestion.value = ''
  questionName.value = ''
  if (!example.value && typeof route.query.report === 'string') {
    state.value = 'loading'
    request++
    pending?.abort()
    try {
      const reports = await $fetch<SavedReport[]>('/api/team-reports')
      if (current !== selection) return
      const report = reports.find(item => item.id === route.query.report)
      if (report) {
        teamReport.value = report
        pinned.value = report.value.pinned
        questionName.value = report.value.name
        setQuestion(report.value.analysis)
        return
      }
      notice.value = 'گزارش ذخیره‌شده پیدا نشد.'
    } catch {
      if (current !== selection) return
      notice.value = 'خواندن گزارش تیم ممکن نبود.'
    }
    setQuestion(fromRoute())
  } else if (typeof route.query.question === 'string' && saved.value.some(question => question.id === route.query.question)) {
    selectSavedQuestion(route.query.question)
  } else {
    setQuestion(fromRoute())
  }
}

watch(() => route.query, () => {
  if (route.path === '/explore' || route.path === '/reports/explore') void loadSelection()
})

onMounted(() => {
  try {
    saved.value = readSavedQuestions()
  } catch {
    notice.value = 'خواندن پرسش‌های ذخیره‌شده ممکن نبود.'
  }
  void loadSelection()
})
onBeforeUnmount(() => { request++; selection++; pending?.abort() })

function download() {
  const url = URL.createObjectURL(new Blob([toCsv(tableFields.value, tableRows.value)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `tarantula-${active.value.source}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const dialog = ref<HTMLDialogElement>()
const detailTitle = ref('')
const detailRow = shallowRef<AnalysisRow>()
const detailGroup = shallowRef<AnalysisRow[]>()

function displayValue(value: AnalysisRow[string] | undefined, field?: Field) {
  if (value == null) return '—'
  return typeof value === 'number' ? nf.format(value) + (field?.suffix ? ` ${field.suffix}` : '') : value
}
const metricValue = (value: number | null) => displayValue(value, metricField.value)

function openGroup(group: typeof result.value.groups[number]) {
  detailGroup.value = group.rows
  detailRow.value = undefined
  detailTitle.value = `ردیف‌های گروه ${group.key ?? 'نامشخص'}`
  dialog.value?.showModal()
}

function openDetail(row: AnalysisRow) {
  if (active.value.group) {
    const group = result.value.groups.find(item => item.key === row.group)
    if (group) openGroup(group)
    return
  }
  detailRow.value = row
  detailGroup.value = undefined
  detailTitle.value = 'جزئیات ردیف'
  dialog.value?.showModal()
}
</script>

<style scoped>
.workspace { max-inline-size: 1380px; margin-inline: auto; display: grid; gap: 12px; }
.intro, .results-head, .actions, .view-switch, .filter-head, .save-form { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.checkbox-label { display: flex; align-items: center; gap: 6px; }
.intro, .results-head { justify-content: space-between; flex-wrap: wrap; }
.intro { margin-block-end: 8px; }
h2 { font-size: var(--t-large-title); margin-block-end: 6px; }
h3 { font-size: var(--t-headline); }
p { color: var(--label-2); font-size: var(--t-footnote); line-height: 1.65; }
.intro p { font-size: var(--t-subhead); }
.work-grid { display: grid; grid-template-columns: minmax(216px, 260px) minmax(0, 1fr); align-items: start; gap: 16px; }
.builder { padding: 14px; display: grid; gap: 12px; }
.builder section { display: grid; gap: 8px; padding-block-end: 12px; border-block-end: 1px solid var(--separator-soft); }
.builder h3 { display: flex; align-items: center; gap: 8px; }
.builder h3 svg { color: var(--tint-text); }
.builder label, .saved, .save-form label { display: grid; gap: 5px; font-size: var(--t-footnote); color: var(--label-2); }
select, input, .control { min-height: var(--target); border-radius: var(--r-sm); border: 1px solid var(--separator); padding: 6px 10px; background: var(--bg); color: var(--label); font: inherit; font-size: var(--t-footnote); }
select, input { inline-size: 100%; min-inline-size: 0; }
.control { display: inline-flex; align-items: center; justify-content: center; gap: 7px; background: var(--surface-2); white-space: nowrap; }
.control:hover:not(:disabled) { background: var(--surface-3); }
.control:disabled { opacity: 0.45; cursor: default; }
.control.primary { color: var(--on-tint); background: var(--tint); border-color: transparent; font-weight: 800; }
.control.primary:hover:not(:disabled) { background: var(--tint-text); }
.control.subtle { justify-self: start; color: var(--tint-text); background: transparent; }
.control.icon { inline-size: var(--target); flex: 0 0 var(--target); }
.filter { border-radius: var(--r-sm); padding: 8px; background: var(--surface-2); display: grid; gap: 6px; }
.results { overflow: hidden; min-inline-size: 0; }
.results-head, .view-switch, .save-form { padding: 12px 16px; border-block-end: 1px solid var(--separator-soft); }
.results-head h3 { font-size: var(--t-title-3); }
.view-switch .control[aria-pressed='true'] { color: var(--tint-text); background: var(--tint-fill); }
.save-form { flex-wrap: wrap; align-items: end; }
.result-note { padding: 10px 16px; border-block-end: 1px solid var(--separator-soft); }
.data-state { margin: 14px; }
.chart { display: grid; gap: 4px; padding: 16px; }
.chart-row { display: grid; grid-template-columns: minmax(65px, 1fr) minmax(40px, 2fr) minmax(62px, auto); gap: 10px; align-items: center; min-height: var(--target); text-align: start; font-size: var(--t-footnote); }
.chart-row:hover { background: var(--surface-2); }
.chart-row strong { text-align: end; font-variant-numeric: tabular-nums; }
.track { background: var(--surface-3); border-radius: 4px; }
.track i { display: block; min-block-size: 10px; background: var(--tint); border-radius: 4px; }
.detail-dialog { color: var(--label); padding: 0; inline-size: min(94vw, 880px); max-block-size: 85dvh; }
.detail-dialog::backdrop { background: rgb(0 0 0 / 0.72); }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin: 0; padding: 16px; }
dl div { padding: 8px 0; border-block-end: 1px solid var(--separator-soft); }
dt { color: var(--label-2); font-size: var(--t-footnote); }
dd { margin: 5px 0 0; overflow-wrap: anywhere; }
@media (max-width: 1030px) { .work-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 767px) { h2 { font-size: var(--t-title-1); } }
</style>
