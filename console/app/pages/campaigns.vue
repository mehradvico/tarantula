<template>
  <div class="campaign">
    <header>
      <h2>ساخت لینک UTM</h2>
      <p>برای هر محل انتشار لینک جدا بساز تا منبع بازدید قابل تشخیص باشد.</p>
    </header>
    <div class="workspace">
      <form class="card editor" @submit.prevent="generate">
        <label><strong>۱. صفحهٔ مقصد</strong>
          <input v-model.trim="input.destination" type="url" required maxlength="2000" dir="ltr" placeholder="https://pastil.pet/" />
        </label>
        <div>
          <h3>۲. محل انتشار و نام کمپین</h3>
          <div class="presets" role="group" aria-label="پیشنهاد محل انتشار">
            <button type="button" class="button" @click="channel('telegram', 'social')">تلگرام</button>
            <button type="button" class="button" @click="channel('instagram', 'social')">اینستاگرام</button>
            <button type="button" class="button" @click="channel('newsletter', 'email')">خبرنامه</button>
            <button type="button" class="button" @click="channel('sms', 'sms')">پیامک</button>
          </div>
          <div class="fields">
            <label>منبع <code dir="ltr">utm_source</code><input v-model.trim="input.source" required maxlength="100" dir="auto" placeholder="telegram" /></label>
            <label>کانال <code dir="ltr">utm_medium</code><input v-model.trim="input.medium" required maxlength="100" dir="auto" placeholder="social" /></label>
            <label>نام کمپین <code dir="ltr">utm_campaign</code><input v-model.trim="input.campaign" required maxlength="100" dir="auto" placeholder="winter-sale" /></label>
          </div>
        </div>
        <details>
          <summary>جزئیات اختیاری تبلیغ و کمپین</summary>
          <div class="fields">
            <label>شناسهٔ کمپین <code dir="ltr">utm_id</code><input v-model.trim="input.id" maxlength="100" dir="auto" placeholder="winter-2026" /></label>
            <label>نسخهٔ تبلیغ <code dir="ltr">utm_content</code><input v-model.trim="input.content" maxlength="100" dir="auto" placeholder="banner-a" /></label>
            <label>واژهٔ هدف <code dir="ltr">utm_term</code><input v-model.trim="input.term" maxlength="100" dir="auto" placeholder="pet-food" /></label>
          </div>
        </details>
        <div class="actions">
          <button type="submit" class="button primary"><Link2 :size="17" /> ساخت لینک</button>
          <button type="button" class="button" @click="fillExample">پر کردن نمونه</button>
        </div>
        <p v-if="error" role="alert" class="error">{{ error }}</p>
      </form>

      <aside class="card result">
        <h3>۳. لینک آمادهٔ انتشار</h3>
        <template v-if="output && !changed">
          <label>لینک UTM
            <textarea ref="outputText" :value="output.url" readonly rows="4" dir="ltr" @focus="outputText?.select()" />
          </label>
          <div class="actions">
            <button type="button" class="button primary" @click="copy(output.url, true)"><Copy :size="16" /> کپی لینک</button>
            <button type="button" class="button" @click="save(output)">ذخیره در این مرورگر</button>
          </div>
        </template>
        <p v-else>{{ changed ? 'برای گرفتن لینک با اطلاعات جدید، دوباره «ساخت لینک» را بزن.' : 'پس از ساخت، لینک را کپی کن و در همان کانال منتشر کن.' }}</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <p>پارامترهای عادی و بخش پایانی آدرس حفظ می‌شوند. برچسب‌های UTM آدرس با فیلدهای فرم به‌روزرسانی می‌شوند.</p>
      </aside>
    </div>

    <section v-if="history.length" class="card library" aria-labelledby="history-title">
      <h3 id="history-title">لینک‌های ذخیره‌شده</h3>
      <ul>
        <li v-for="link in history" :key="link.url">
          <div><strong>{{ link.campaign }}</strong><p><bdi>{{ link.source }}</bdi> · <bdi>{{ link.medium }}</bdi></p></div>
          <div class="actions">
            <button type="button" class="button" @click="copy(link.url)">کپی لینک</button>
            <button type="button" class="button" @click="persist(history.filter(item => item.url !== link.url), 'لینک از فهرست حذف شد.')">حذف از فهرست</button>
          </div>
        </li>
      </ul>
      <p v-if="notice" role="status">{{ notice }}</p>
    </section>
    <CampaignPerformance />
  </div>
</template>

<script setup lang="ts">
import { Copy, Link2 } from 'lucide-vue-next'
import { buildCampaignUrl, type CampaignInput, type CampaignLink } from '~/utils/campaign'

definePageMeta({ title: 'ساخت لینک UTM', alias: '/marketing/campaigns' })
const input = reactive<CampaignInput>({ destination: '', source: '', medium: '', campaign: '', content: '', term: '', id: '' })
const storage = 'tarantula:campaign-links:v1'
const error = ref('')
const notice = ref('')
const output = ref<CampaignLink>()
const outputText = ref<HTMLTextAreaElement>()
const history = ref<CampaignLink[]>([])
const signature = ref('')
const changed = computed(() => Boolean(output.value && JSON.stringify(input) !== signature.value))

function channel(source: string, medium: string) {
  Object.assign(input, { source, medium })
}

function fillExample() {
  Object.assign(input, { destination: 'https://pastil.pet/', source: 'telegram', medium: 'social', campaign: 'winter-sale', content: '', term: '', id: '' })
  generate()
}

function generate() {
  error.value = ''
  notice.value = ''
  try {
    output.value = {
      url: buildCampaignUrl(input), campaign: input.campaign, source: input.source, medium: input.medium, createdAt: new Date().toISOString(),
    }
    signature.value = JSON.stringify(input)
  } catch (failure) {
    output.value = undefined
    error.value = failure instanceof Error ? failure.message : 'ساخت لینک انجام نشد.'
  }
}

async function copy(value: string, selectResult = false) {
  try {
    await navigator.clipboard.writeText(value)
    notice.value = 'لینک کپی شد.'
  } catch {
    if (selectResult) {
      outputText.value?.focus()
      outputText.value?.select()
    }
    notice.value = 'مرورگر اجازهٔ کپی نداد.'
  }
}

function persist(items: CampaignLink[], message: string) {
  try {
    localStorage.setItem(storage, JSON.stringify(items))
    history.value = items
    notice.value = message
  } catch {
    notice.value = 'مرورگر اجازهٔ ذخیره نداد.'
  }
}

function save(link: CampaignLink) {
  const other = history.value.filter(item => item.url !== link.url)
  if (other.length >= 100) {
    notice.value = 'فهرست ۱۰۰ لینک ذخیره دارد.'
    return
  }
  persist([link, ...other], 'لینک در این مرورگر ذخیره شد.')
}

onMounted(() => {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(storage) ?? '[]')
    if (Array.isArray(values)) history.value = values.filter((item): item is CampaignLink =>
      item !== null && typeof item === 'object'
      && typeof item.url === 'string' && /^https?:\/\//.test(item.url)
      && ['campaign', 'source', 'medium', 'createdAt'].every(key => typeof item[key] === 'string'),
    ).slice(0, 100)
  } catch {
    notice.value = 'خواندن لینک‌های ذخیره‌شده ممکن نبود.'
  }
})
</script>

<style scoped>
.campaign { display: grid; gap: 18px; max-inline-size: 1120px; margin-inline: auto; }
h2 { font-size: clamp(1.7rem, 3vw, 2.2rem); margin-block-end: 6px; }
h3, label > strong { font-size: 1rem; }
p, code { color: var(--label-2); font-size: .83rem; line-height: 1.65; }
.workspace { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, .8fr); gap: 14px; align-items: start; }
.editor, .result, .library { display: grid; gap: 14px; min-inline-size: 0; padding: 18px; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(122px, 1fr)); gap: 8px; }
label { display: grid; min-inline-size: 0; gap: 5px; font-size: .85rem; }
code { justify-self: start; }
input, textarea { inline-size: 100%; min-inline-size: 0; min-height: 44px; padding: 8px; border-radius: 8px; color: var(--label); background: var(--bg); border: 1px solid var(--separator); font: inherit; }
textarea { resize: vertical; font: .82rem/1.5 monospace; }
.actions, .presets { display: flex; flex-wrap: wrap; gap: 7px; }
.presets { margin: 8px 0 11px; }
.button { display: inline-flex; gap: 6px; align-items: center; min-height: var(--target); padding-inline: 10px; border-radius: 8px; border: 1px solid var(--separator); font-size: .81rem; }
.button:hover { border-color: var(--tint-text); }
.primary { color: var(--on-tint); background: var(--tint); border-color: transparent; font-weight: 800; }
summary { min-height: 42px; cursor: pointer; color: var(--label-2); font-size: .84rem; padding-block: 9px; }
.error { color: #ff9a87; }
.library ul { list-style: none; margin: 0; padding: 0; }
.library li { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding-block: 9px; border-block-end: 1px solid var(--separator-soft); }
.library li strong { overflow-wrap: anywhere; }
@media (max-width: 880px) { .workspace { grid-template-columns: minmax(0, 1fr); } }
</style>
