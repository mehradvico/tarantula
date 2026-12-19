<template>
  <main class="login">
    <section class="card glass" aria-labelledby="login-h">
      <img src="/logo.png" alt="Tarantula" class="logo" />
      <h1 id="login-h" class="title">{{ $t("ورود ادمین‌های پاستیل") }}</h1>
      <p class="sub">{{ $t("با همان شماره و رمزی وارد شوید که برای پنل پاستیل دارید.") }}</p>

      <p v-if="$route.query.sso === 'failed'" class="error" role="alert">{{ $t('ورود از پنل پاستیل تأیید نشد؛ از آیکن هدر دوباره تلاش کنید یا با روش معمول وارد شوید.') }}</p>
      <form v-if="step === 'mobile'" novalidate @submit.prevent="start">
        <label class="field">
          <span>{{ $t("شماره‌ی موبایل") }}</span>
          <input v-model.trim="mobile" type="tel" inputmode="numeric" autocomplete="username" dir="ltr" placeholder="09123456789" required autofocus />
        </label>
        <p v-if="error" class="error" role="alert">{{ $t(error) }}</p>
        <button type="submit" class="primary" :disabled="busy || !mobile">{{ $t(busy ? 'در حال بررسی…' : 'ادامه') }}</button>
      </form>

      <form v-else-if="step === 'password'" novalidate @submit.prevent="afterPassword">
        <p class="who" dir="ltr">{{ $t(mobile) }}<button type="button" class="link" @click="back">{{ $t("تغییر") }}</button></p>
        <div class="field">
          <label for="tarantula-password">{{ $t("رمز عبور") }}</label>
          <div class="password-field" dir="ltr">
            <input id="tarantula-password" ref="passwordInput" v-model="password" :type="passwordVisible ? 'text' : 'password'"
              autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required autofocus
              :aria-describedby="twoFactor ? 'password-sms-hint' : undefined" />
            <button type="button" class="password-visibility" aria-controls="tarantula-password"
              :aria-label="passwordVisibilityLabel" :title="passwordVisibilityLabel" :disabled="busy" @click="passwordVisible = !passwordVisible">
              <component :is="passwordVisible ? EyeOff : Eye" :size="18" aria-hidden="true" />
            </button>
          </div>
          <small v-if="twoFactor" id="password-sms-hint">{{ $t("در مرحله‌ی بعد کد تأیید به شماره‌ی شما پیامک می‌شود.") }}</small>
        </div>
        <p v-if="error" class="error" role="alert">{{ $t(error) }}</p>
        <button type="submit" class="primary" :disabled="busy || !password">{{ $t(busy ? (twoFactor ? 'در حال ارسال کد…' : 'در حال ورود…') : (twoFactor ? 'ادامه و دریافت کد' : 'ورود')) }}</button>
      </form>

      <form v-else novalidate @submit.prevent="login">
        <p class="who" dir="ltr">{{ $t(mobile) }}<button type="button" class="link" @click="toPassword">{{ $t("بازگشت") }}</button></p>
        <div class="field">
          <span>{{ $t("کد تأیید ۶ رقمی ادمین") }}</span>
          <OtpCodeInput v-model="code" :disabled="busy" :invalid="Boolean(error) && !correctingPassword" />
          <small>{{ $t("کد به شماره‌ی شما پیامک شد.") }}<button type="button" class="link" :disabled="busy || cooldown > 0" @click="resend">{{ $t(cooldown > 0 ? `ارسال دوباره (${nf.format(cooldown)})` : 'ارسال دوباره') }}</button>
          </small>
        </div>
        <div v-if="correctingPassword" class="field">
          <label for="tarantula-password">{{ $t("رمز عبور پنل پاستیل") }}</label>
          <div class="password-field" dir="ltr">
            <input id="tarantula-password" ref="passwordInput" v-model="password" :type="passwordVisible ? 'text' : 'password'"
              autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" required :disabled="busy" />
            <button type="button" class="password-visibility" aria-controls="tarantula-password"
              :aria-label="passwordVisibilityLabel" :title="passwordVisibilityLabel" :disabled="busy" @click="passwordVisible = !passwordVisible">
              <component :is="passwordVisible ? EyeOff : Eye" :size="18" aria-hidden="true" />
            </button>
          </div>
        </div>
        <p v-if="error" class="error" role="alert">{{ $t(error) }}</p>
        <button type="submit" class="primary" :disabled="busy || !password || !isCompleteOtpCode(code)">{{ $t(busy ? 'در حال ورود…' : 'ورود') }}</button>
      </form>

      <p class="note">{{ $t("فقط ادمین‌هایی که در پنل پاستیل دسترسی دارند وارد می‌شوند. ورود به تارانتولا نشست وب‌اپ یا اپ شما در پاستیل را می‌بندد؛ نشست پنل پاستیل باز می‌ماند.") }}</p>
    </section>
  </main>
</template>

<script setup lang="ts">
import { Eye, EyeOff } from 'lucide-vue-next'
import { isCompleteOtpCode } from '../../shared/utils/otp'

const loginRoute=useRoute()
const localeUi = useLocale()

definePageMeta({ layout: false, title: 'ورود' })

const nf = localeUi.numberFormatter()
const auth = useState<{ name: string; required: boolean } | null>('auth', () => null)
const loginMotion = useState('admin-login-motion', () => false)

const step = ref<'mobile' | 'password' | 'code'>('mobile')
const mobile = ref('')
const password = ref('')
const passwordInput = ref<HTMLInputElement | null>(null)
const passwordVisible = ref(false)
const passwordVisibilityLabel = computed(() => localeUi.t(passwordVisible.value ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'))
const correctingPassword = ref(false)
const code = ref('')
const twoFactor = ref(false)
const busy = ref(false)
const error = ref('')
const cooldown = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

watch(step, () => { passwordVisible.value = false })

const messageOf = (e: unknown, fallback: string) => (e as { data?: { message?: string } })?.data?.message || fallback

function startCooldown() {
  cooldown.value = 60
  clearInterval(timer)
  timer = setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0) clearInterval(timer)
  }, 1000)
}

async function start() {
  busy.value = true
  error.value = ''
  try {
    const r = await $fetch<{ ok: boolean; twoFactor?: boolean; message?: string }>('/api/auth/start', { method: 'POST', body: { mobile: mobile.value } })
    if (!r.ok) {
      error.value = r.message || 'بررسی شماره انجام نشد.'
      return
    }
    twoFactor.value = r.twoFactor === true
    step.value = 'password'
  } catch (e) {
    error.value = messageOf(e, 'بررسی شماره انجام نشد.')
  } finally {
    busy.value = false
  }
}

/** Asks Pastil to SMS the code (after the password step, and for "send again"). Returns true when it was sent. */
async function sendCode(): Promise<boolean> {
  busy.value = true
  error.value = ''
  try {
    const r = await $fetch<{ ok: boolean; message?: string }>('/api/auth/code', { method: 'POST', body: { mobile: mobile.value } })
    if (!r.ok) {
      error.value = r.message || 'ارسال کد انجام نشد.'
      return false
    }
    code.value = ''
    startCooldown()
    return true
  } catch (e) {
    error.value = messageOf(e, 'ارسال کد انجام نشد.')
    return false
  } finally {
    busy.value = false
  }
}

async function resend() {
  await sendCode()
}

/** Password step done: accounts with two-step verification get the SMS code, the others sign in now. */
async function afterPassword() {
  if (!twoFactor.value) return login()
  passwordVisible.value = false
  if (await sendCode()) {
    step.value = 'code'
  }
}

function toPassword() {
  step.value = 'password'
  correctingPassword.value = false
  code.value = ''
  error.value = ''
}

async function login() {
  passwordVisible.value = false
  if (twoFactor.value && !isCompleteOtpCode(code.value)) {
    error.value = 'کد ۶ رقمی پیامک‌شده را کامل وارد کنید.'
    return
  }
  let focusPassword = false
  busy.value = true
  error.value = ''
  try {
    const r = await $fetch<{ ok: boolean; name?: string; message?: string; retryPassword?: boolean }>('/api/auth/login', {
      method: 'POST',
      body: { mobile: mobile.value, password: password.value, code: twoFactor.value ? code.value : '' },
    })
    if (!r.ok) {
      error.value = r.message || 'ورود انجام نشد.'
      if (r.retryPassword) {
        password.value = ''
        correctingPassword.value = twoFactor.value
        focusPassword = true
      } else if (!twoFactor.value) {
        password.value = ''
      }
      return
    }
    password.value = ''
    auth.value = { name: r.name ?? 'ادمین', required: true }
    loginMotion.value = true
    const returnTo=typeof loginRoute.query.returnTo==='string'?String(loginRoute.query.returnTo):''
    await navigateTo(/^\/shared\/[A-Za-z0-9_-]{43}$/.test(returnTo)?returnTo:'/',{external:!!returnTo&&/^\/shared\/[A-Za-z0-9_-]{43}$/.test(returnTo)})
  } catch (e) {
    loginMotion.value = false
    error.value = messageOf(e, 'ورود انجام نشد.')
    if (!twoFactor.value) password.value = ''
  } finally {
    busy.value = false
    if (focusPassword) {
      await nextTick()
      passwordInput.value?.focus()
    }
  }
}

function back() {
  step.value = 'mobile'
  password.value = ''
  correctingPassword.value = false
  code.value = ''
  error.value = ''
}

onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.login { min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px; }
.card { width: min(100%, 440px); padding: 32px 28px; border-radius: var(--r-xl); display: grid; gap: 14px; }
.logo { width: 180px; max-width: 70%; height: auto; margin-inline: auto; mix-blend-mode: screen; }
.title { text-align: center; font-size: var(--t-title-2); font-weight: 600; }
.sub { text-align: center; color: var(--label-2); font-size: var(--t-subhead); line-height: 1.7; }
form { display: grid; gap: 14px; margin-top: 4px; }
.field { display: grid; gap: 6px; font-size: var(--t-subhead); color: var(--label-2); }
.field input { height: var(--target); padding-inline: 14px; border: 1px solid var(--separator-soft); border-radius: var(--r-md); background: rgb(255 255 255 / 0.06); color: var(--label); font-size: var(--t-callout); outline: none; text-align: left; }
.field input:focus { border-color: var(--tint); background: var(--tint-fill); }
.field small { color: var(--label-3); font-size: var(--t-caption); }
.password-field { position: relative; }
.password-field input { display: block; inline-size: 100%; padding-inline-end: var(--target); }
.password-field input::-ms-reveal { display: none; }
.password-visibility { position: absolute; inset-block: 0; inset-inline-end: 0; inline-size: var(--target); display: grid; place-items: center; border-radius: var(--r-md); color: var(--label-2); }
.password-visibility:hover:not(:disabled) { color: var(--tint-text); }
.password-visibility:focus-visible { outline: 2px solid var(--tint); outline-offset: -4px; }
.password-visibility:disabled { opacity: 0.55; }
.who { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 14px; border-radius: var(--r-md); background: rgb(255 255 255 / 0.06); font-size: var(--t-callout); }
.link { color: var(--tint-text); font-weight: 600; padding: 0 4px; }
.link:disabled { color: var(--label-3); }
.primary { min-height: var(--target); border-radius: var(--r-pill); background: var(--tint); color: var(--on-tint); font-weight: 600; font-size: var(--t-callout); transition: background-color 0.2s ease, transform 0.2s var(--ease); }
.primary:hover:not(:disabled) { background: var(--tint-text); }
.primary:active:not(:disabled) { transform: scale(0.98); }
.primary:disabled { opacity: 0.5; }
.error { padding: 10px 14px; border-radius: var(--r-md); background: rgb(255 69 58 / 0.12); color: #ff9b94; font-size: var(--t-subhead); }
.note { color: var(--label-3); font-size: var(--t-caption); line-height: 1.8; text-align: center; }
@media (max-width: 420px) { .card { padding-inline: 16px; } }
@media (max-width: 360px) { .login { padding-inline: 8px; } .card { padding-inline: 8px; } }
</style>
