<template>
  <div class="data-tool">
    <header><h2>بازپخش نشست</h2><p>صفحه‌ها، کلیک‌ها و خطاهای ثبت‌شدهٔ هر نشست را به ترتیب زمان مرور کن.</p></header>
    <div class="actions">
      <label>بازه <select v-model.number="hours"><option v-for="period in periods" :key="period.value" :value="period.value">{{ period.label }}</option></select></label>
      <button class="tool-button" type="button" :disabled="status === 'pending'" @click="refresh()">تازه‌سازی</button>
    </div>
    <p v-if="status === 'pending'" role="status">در حال دریافت نشست‌ها…</p>
    <template v-else-if="error"><p role="alert" class="failure">{{ behaviorError(error) }}</p><NuxtLink class="tool-button" to="/bi?view=health">سلامت اتصال‌ها</NuxtLink></template>
    <p v-else-if="!data?.sessions.length">نشست دارای رویداد قابل بازپخش در این بازه ثبت نشده است.</p>
    <div v-else class="split">
      <section class="card panel" aria-labelledby="session-list">
        <h3 id="session-list">نشست‌های اخیر</h3>
        <p>{{ numbers.format(data.sessions.length) }} از {{ numbers.format(data.totalSessions) }} نشست</p>
        <label>جست‌وجو در نشست‌های نمایش‌داده‌شده
          <input v-model.trim="search" placeholder="نام صفحه، کلیک یا خطا" />
        </label>
        <ol class="session-list">
          <li v-for="{ row, index } in visibleSessions" :key="index">
            <button type="button" class="tool-button" :aria-pressed="choice === index" @click="select(index)">
              <span>نشست {{ numbers.format(index + 1) }}</span><small>{{ clock.format(new Date(row.start)) }} · {{ numbers.format(row.eventCount) }} رویداد</small>
            </button>
          </li>
        </ol>
        <p v-if="!visibleSessions.length">نشستی با این عبارت پیدا نشد.</p>
      </section>
      <section v-if="session && frame" class="card panel" aria-labelledby="session-timeline">
        <h3 id="session-timeline">توالی رویدادها</h3>
        <div class="frame" aria-live="off">
          <strong>{{ behaviorEventLabel(frame.name) }}</strong><bdi>{{ frame.page ? journeyPageLabel(frame.page) : 'صفحهٔ نامشخص' }}</bdi>
          <bdi v-if="frame.page" dir="ltr">{{ frame.page }}</bdi><small>{{ clock.format(new Date(frame.at)) }}</small>
        </div>
        <div class="actions">
          <button type="button" class="tool-button" :disabled="session.steps.length < 2" @click="toggle">{{ playing ? 'مکث' : 'پخش' }}</button>
          <button type="button" class="tool-button" :disabled="position === 0" @click="seek(position - 1)">قبلی</button>
          <button type="button" class="tool-button" :disabled="position >= session.steps.length - 1" @click="seek(position + 1)">بعدی</button>
          <span>{{ numbers.format(position + 1) }} از {{ numbers.format(session.steps.length) }}</span>
        </div>
        <input aria-label="مرحلهٔ بازپخش" type="range" :min="0" :max="session.steps.length - 1" :value="position" @input="seek(Number(($event.target as HTMLInputElement).value))" />
        <ol class="frames">
          <li v-for="(step, index) in session.steps" :key="index">
            <button type="button" :aria-current="index === position ? 'step' : undefined" @click="seek(index)">
              <span>{{ numbers.format(index + 1) }}. {{ behaviorEventLabel(step.name) }}</span>
              <span><strong>{{ step.page ? journeyPageLabel(step.page) : 'صفحهٔ نامشخص' }}</strong><bdi v-if="step.page" dir="ltr">{{ step.page }}</bdi></span>
              <time :datetime="step.at">{{ clock.format(new Date(step.at)) }}</time>
            </button>
          </li>
        </ol>
        <p v-if="session.eventCount > session.steps.length">{{ numbers.format(session.steps.length) }} رویداد اول نمایش داده شده است.</p>
        <p>بازپخش از توالی رویدادها ساخته شده است. تصویر صفحه و محتوای فرم‌ها جمع‌آوری نمی‌شود.</p>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { behaviorError, behaviorEventLabel, reportPeriods, type ReplayReport } from '~/utils/behavior'
import { numbers } from '~/utils/dashboard'
import { journeyPageLabel } from '~/utils/journey'

definePageMeta({ title: 'بازپخش نشست' })
const route = useRoute()
const periods = [...reportPeriods, { value: 720, label: '۳۰ روز اخیر' }]
const initialHours = Number(route.query.hours)
const hours = ref(periods.some(period => period.value === initialHours) ? initialHours : 1)
const { data, error, status, refresh } = useAsyncData('session-replay', (_, { signal }) =>
  $fetch<ReplayReport>('/api/behavior/sessions', { query: { hours: hours.value }, signal }), { server: false, watch: [hours] })
const choice = ref(0)
const position = ref(0)
const playing = ref(false)
const search = ref('')
const visibleSessions = computed(() => {
  const term = search.value.toLocaleLowerCase()
  return (data.value?.sessions ?? []).map((row, index) => ({ row, index }))
    .filter(({ row }) => !term || row.steps.some(step => [step.name, behaviorEventLabel(step.name), step.page,
      step.page ? journeyPageLabel(step.page) : null].some(value => value?.toLocaleLowerCase().includes(term))))
})
const session = computed(() => data.value?.sessions[choice.value])
const frame = computed(() => session.value?.steps[position.value])
const clock = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Asia/Tehran' })
let timer: ReturnType<typeof setTimeout> | undefined

function pause() { clearTimeout(timer); playing.value = false }
function seek(index: number) { pause(); position.value = index }
function select(index: number) { choice.value = index; seek(0) }
function step() {
  const next = session.value?.steps[position.value + 1]
  if (!playing.value || !next || !frame.value) { pause(); return }
  const gap = Date.parse(next.at) - Date.parse(frame.value.at)
  timer = setTimeout(() => { position.value++; step() }, Math.min(2500, Math.max(250, gap)))
}
function toggle() {
  if (playing.value || !session.value) { pause(); return }
  if (position.value >= session.value.steps.length - 1) position.value = 0
  playing.value = true
  step()
}

watch(data, () => select(0))
watch(hours, pause)
onBeforeUnmount(pause)
</script>

<style scoped>
.session-list, .frames { list-style: none; padding: 0; display: grid; gap: 5px; }
.session-list button { width: 100%; justify-content: space-between; flex-wrap: wrap; }
.session-list button[aria-pressed='true'], .frames button[aria-current='step'] { border-color: var(--tint); background: var(--tint-fill); }
.frame { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 16px; border: 1px solid var(--separator-soft); border-radius: var(--r-md); }
.frame small, .frames time { color: var(--label-2); }
.frames { max-block-size: 360px; overflow: auto; }
.frames button { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) max-content; gap: 8px; width: 100%; text-align: start; align-items: center; min-block-size: 44px; padding-inline: 8px; border: 1px solid var(--separator-soft); border-radius: var(--r-sm); }
.frames button bdi { display: block; overflow-wrap: anywhere; color: var(--label-2); font-size: .78rem; }
.session-list + p { padding-block-start: 6px; }
</style>
