<template>
  <div class="page">
    <div class="intro">
      <h2 class="large-title">پایش زنده</h2>
      <p class="sub">Userهای آنلاین و آخرین صفحه‌ای که مشاهده کرده‌اند</p>
    </div>

    <div class="grid">
      <!-- Live users -->
      <section class="card hero" aria-labelledby="live-h">
        <header class="card-head">
          <div>
            <h3 id="live-h" class="card-title">همین لحظه آنلاین‌اند</h3>
            <p class="muted">Userهایی که در {{ windowLabel }} اخیر رویدادی فرستاده‌اند</p>
          </div>
          <SegmentedControl v-model="windowSeconds" :options="windows" label="بازه‌ی زمانی" />
        </header>

        <div class="count-row">
          <p class="big tabular" aria-live="polite">{{ snapshot ? nf.format(snapshot.onlineUsers) : '—' }}</p>
          <div class="status" :class="status">
            <span class="dot" />
            <span>{{ statusText }}</span>
          </div>
        </div>

        <p class="muted">
          وارد‌شده: <strong class="tabular">{{ snapshot ? nf.format(snapshot.signedInUsers) : '—' }}</strong>
          <span class="sep">·</span> آخرین به‌روزرسانی: <strong class="tabular">{{ updatedAt }}</strong>
        </p>

        <LiveSparkline :values="history" />
        <div v-if="status === 'error'" class="error" role="alert">
          <p>{{ message }}</p>
          <NuxtLink to="/bi?view=health">بررسی سلامت اتصال‌ها</NuxtLink>
        </div>
      </section>

      <!-- Top pages -->
      <section class="card" aria-labelledby="pages-h">
        <header class="card-head">
          <div>
            <h3 id="pages-h" class="card-title">صفحه‌های فعلی</h3>
            <p class="muted">هر User روی آخرین صفحه‌ای که دیده شمرده می‌شود</p>
          </div>
        </header>
        <ul v-if="snapshot?.topPages.length" class="pages">
          <li v-for="p in snapshot.topPages" :key="p.path">
            <div class="page-row">
              <span class="path" dir="ltr" :title="p.path">{{ p.path }}</span>
              <span class="n tabular">{{ nf.format(p.users) }}</span>
            </div>
            <div class="bar"><i :style="{ width: `${(p.users / maxUsers) * 100}%` }" /></div>
          </li>
        </ul>
        <div v-else class="empty">
          <Activity :size="30" />
          <span>{{ snapshot ? 'در این بازه صفحهٔ فعالی ثبت نشده.' : 'فهرست صفحه‌ها پس از دریافت داده نمایش داده می‌شود.' }}</span>
        </div>
      </section>

    </div>
  </div>
</template>

<script setup lang="ts">
import { Activity } from 'lucide-vue-next'

definePageMeta({ title: 'پایش زنده' })
const nf = new Intl.NumberFormat('fa-IR')
const { windowSeconds, snapshot, status, message, history } = useLive()

const windows = [
  { label: '۱ دقیقه', value: 60 },
  { label: '۵ دقیقه', value: 300 },
  { label: '۱۵ دقیقه', value: 900 },
]
const windowLabel = computed(() => windows.find((w) => w.value === windowSeconds.value)?.label ?? '')
const maxUsers = computed(() => Math.max(1, ...(snapshot.value?.topPages.map((p) => p.users) ?? [1])))
const statusText = computed(() => ({ live: 'زنده', connecting: 'در حال اتصال…', error: 'قطع شد' })[status.value])
const updatedAt = computed(() => (snapshot.value ? new Date(snapshot.value.at).toLocaleTimeString('fa-IR') : '—'))

</script>

<style scoped>
.page { max-width: 1180px; margin-inline: auto; }
.intro { margin-bottom: 22px; }
.large-title { font-size: var(--t-large-title); font-weight: 900; line-height: 1.2; }
.sub { margin-top: 4px; color: var(--label-2); font-size: var(--t-callout); }
.sub strong { color: var(--tint-text); }

.grid { display: grid; grid-template-columns: 1.7fr 1fr; gap: 16px; }
/* Grid items may shrink below their content, so long code lines scroll inside the card instead of widening the page. */
.grid > * { min-width: 0; }
.hero { grid-row: span 1; }
.card { padding: 24px; display: flex; flex-direction: column; gap: 14px; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.card-title { font-size: var(--t-headline); font-weight: 800; }
.muted { color: var(--label-2); font-size: var(--t-subhead); line-height: 1.6; }
.muted strong { color: var(--label); }
.sep { margin-inline: 6px; color: var(--label-4); }

.count-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.big { font-size: clamp(4.5rem, 11vw, 7.5rem); font-weight: 900; line-height: 1; color: var(--tint); letter-spacing: -0.02em; }
.status { display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: var(--r-pill); background: rgb(255 255 255 / 0.07); color: var(--label-2); font-size: var(--t-footnote); font-weight: 700; }
.status .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--warn); }
.status.live { color: var(--ok); background: rgb(48 209 88 / 0.12); }
.status.live .dot { background: var(--ok); animation: pulse 1.8s infinite; }
.status.error { color: var(--bad); background: rgb(255 69 58 / 0.12); }
.status.error .dot { background: var(--bad); }
.error { padding: 12px 14px; border-radius: var(--r-md); background: rgb(255 69 58 / 0.12); color: #ff9b94; font-size: var(--t-subhead); }
.error a { display: inline-block; margin-top: 6px; text-decoration: underline; }
@keyframes pulse { 0% { box-shadow: 0 0 0 0 rgb(48 209 88 / 0.6); } 70% { box-shadow: 0 0 0 9px rgb(48 209 88 / 0); } 100% { box-shadow: 0 0 0 0 rgb(48 209 88 / 0); } }

.pages { margin: 0; padding: 0; list-style: none; display: grid; gap: 14px; }
.page-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.path { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; font-size: var(--t-callout); }
.n { font-weight: 800; color: var(--tint-text); font-size: var(--t-callout); }
.bar { height: 6px; margin-top: 8px; border-radius: 3px; background: rgb(255 255 255 / 0.08); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: 3px; background: var(--tint); transition: width 0.6s var(--ease); }
.empty { display: grid; justify-items: center; gap: 10px; padding: 28px 8px; color: var(--label-3); font-size: var(--t-subhead); }


@media (max-width: 960px) { .grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 767px) { .card { padding: 18px; } .large-title { font-size: var(--t-title-1); } }
</style>
