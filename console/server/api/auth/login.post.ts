import { MOBILE, checkOtp, firstMessage, hasAdminAccess, isAdminMobile, normalizeMobile, signIn, signOut } from '../../utils/pastilAuth'
import { clientIp, tooMany } from '../../utils/rateLimit'
import { assertSameOrigin } from '../../utils/origin'
import { issueSession } from '../../utils/session'
import { isCompleteOtpCode } from '../../../shared/utils/otp'

// Step 2: mobile + password (+ the SMS code when the account uses two-step verification), checked by Pastil itself.
// Expected failures answer HTTP 200 with { ok: false, message } (see start.post.ts for why).
const fail = (message: string) => ({ ok: false as const, message })

export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const body = await readBody<{ mobile?: string; password?: string; code?: string }>(event)
  const mobile = normalizeMobile(body?.mobile)
  const password = String(body?.password ?? '')
  const code = normalizeMobile(body?.code)

  if (tooMany(`login:ip:${clientIp(event)}`, 12, 10 * 60_000) || tooMany(`login:m:${mobile}`, 8, 10 * 60_000)) {
    return fail('تلاش‌های زیاد؛ چند دقیقه بعد دوباره امتحان کنید.')
  }
  if (!MOBILE.test(mobile) || !password || password.length > 200) return fail('شماره و رمز را کامل وارد کنید.')
  if (code && !isCompleteOtpCode(code)) return fail('کد ۶ رقمی پیامک‌شده را کامل وارد کنید.')

  let token = ''
  try {
    // Never forward a password for a number that is not an admin.
    if (!(await isAdminMobile(event, mobile))) return fail('این شماره دسترسی ادمین ندارد.')

    // Pastil only accepts the SMS code in signin after CheckOtp marked it verified.
    if (code) {
      const checked = await checkOtp(event, mobile, code)
      if (!checked.isSuccess) return fail(firstMessage(checked) || 'کد وارد شده اشتباه است.')
    }

    const result = await signIn(event, mobile, password, code)
    if (!result.isSuccess || !result.data?.token) {
      const message = firstMessage(result)
      if (!result.isSuccess && result.code === 0 && message === 'کاربر یافت نشد') {
        return { ...fail('رمز ورود پنل پاستیل تأیید نشد. رمز را دوباره وارد کنید.'), retryPassword: true as const }
      }
      // Log only the shape of the answer (never the token), so a failure without a message can be diagnosed.
      console.error('[login] Pastil sign-in not accepted:', JSON.stringify({
        isSuccess: result.isSuccess,
        code: result.code,
        messages: result.messages,
        hasData: Boolean(result.data),
        dataKeys: result.data ? Object.keys(result.data) : [],
      }))
      // Pastil's own Persian message (wrong password, wrong code, too many attempts...) is safe to show.
      return fail(message || `ورود انجام نشد (کد ${result.code ?? '؟'}). رمز و کد پیامکی را دوباره بررسی کنید.`)
    }

    token = result.data.token
    if (!(await hasAdminAccess(event, token))) return fail('این حساب دسترسی ادمین ندارد.')

    const name = `${result.data.firstName ?? ''} ${result.data.lastName ?? ''}`.trim() || 'ادمین'
    issueSession(event, { uid: result.data.userId, name })
    return { ok: true as const, name }
  } catch {
    return fail('اتصال به پاستیل برقرار نشد؛ کمی بعد دوباره امتحان کنید.')
  } finally {
    // Tarantula keeps no Pastil token: the proof is done, the session is ours.
    if (token) await signOut(event, token)
  }
})
