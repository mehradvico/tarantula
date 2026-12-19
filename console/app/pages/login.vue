<template>
  <main class="login data-tool">
    <section class="card panel" aria-labelledby="login-title">
      <img src="/logo-mark.png" width="52" height="52" alt="تارانتولا" />
      <h2 id="login-title">ورود ادمین پاستیل</h2>
      <p>با حساب مدیریتی پاستیل وارد کنسول تارانتولا شو.</p>
      <form class="login-form" @submit.prevent="signIn">
        <label>شمارهٔ موبایل <input v-model="mobile" dir="ltr" type="tel" autocomplete="username" inputmode="numeric" maxlength="11" required /></label>
        <label>رمز عبور <input v-model="password" dir="auto" type="password" autocomplete="current-password" maxlength="256" required /></label>
        <details :open="otpSent || undefined">
          <summary>ورود دومرحله‌ای</summary>
          <label>کد یک‌بارمصرف <input v-model="code" dir="ltr" autocomplete="one-time-code" inputmode="numeric" maxlength="8" /></label>
          <button type="button" class="tool-button" :disabled="pending || !/^09[0-9]{9}$/.test(digits(mobile))" @click="requestCode">دریافت کد</button>
          <p v-if="otpSent" role="status">درخواست کد ثبت شد. پیامک همان شماره را بررسی کن.</p>
        </details>
        <button type="submit" class="tool-button" :disabled="pending">{{ pending ? 'در حال بررسی…' : 'ورود' }}</button>
        <p v-if="error" class="failure" role="alert">{{ error }}</p>
      </form>
    </section>
  </main>
</template>

<script setup lang="ts">
definePageMeta({ layout: false, title: 'ورود ادمین' })
const route = useRoute()
const mobile = ref('')
const password = ref('')
const code = ref('')
const pending = ref(false)
const otpSent = ref(false)
const error = ref('')
const digits = (value: string) => value.trim().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))

function showError(failure: unknown) {
  const response = failure as { statusCode?: number; data?: { statusMessage?: string } }
  if (response.statusCode === 429) return 'تعداد تلاش‌ها زیاد است. کمی صبر کن و دوباره امتحان کن.'
  if (response.statusCode === 400) return 'شماره، رمز و کد یک‌بارمصرف را بررسی کن.'
  if (response.data?.statusMessage === 'admin_login_unconfigured') return 'ورود ادمین برای این آدرس پیکربندی نشده است.'
  if ([502, 503, 504].includes(response.statusCode ?? 0)) return 'سرویس ورود پاستیل در دسترس نیست یا پیکربندی آن کامل نشده است.'
  return 'ورود تأیید نشد. اطلاعات حساب و دسترسی ادمین را بررسی کن. اگر ورود دومرحله‌ای فعال است، کد را هم وارد کن.'
}

async function signIn() {
  if (pending.value) return
  pending.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: { mobile: digits(mobile.value), password: password.value, code: digits(code.value) || undefined } })
    password.value = ''
    code.value = ''
    const next = route.query.next
    const target = typeof next === 'string' && /^\/(?![\/\\])/.test(next) && !/[\\\x00-\x1f]/.test(next)
      && !/^\/login(?:[/?#]|$)/i.test(next) ? next : '/'
    await navigateTo(target)
  } catch (failure) { error.value = showError(failure) }
  finally { pending.value = false }
}

async function requestCode() {
  pending.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/otp', { method: 'POST', body: { mobile: digits(mobile.value) } })
    otpSent.value = true
  } catch (failure) { error.value = showError(failure) }
  finally { pending.value = false }
}
</script>

<style scoped>
.login { min-block-size: 100dvh; place-items: center; padding: 18px; }
.login > section { width: min(100%, 430px); }
.login-form, label { display: grid; gap: 8px; }
.login-form input { min-block-size: 44px; padding-inline: 8px; border: 1px solid var(--separator-soft); border-radius: var(--r-md); color: var(--label); background: var(--surface-3); }
details > :not(summary) { margin-block-start: 8px; }
</style>
