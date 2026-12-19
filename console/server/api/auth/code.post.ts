import { MOBILE, isAdminMobile, lookup, normalizeMobile, sendOtp } from '../../utils/pastilAuth'
import { clientIp, tooMany } from '../../utils/rateLimit'
import { assertSameOrigin } from '../../utils/origin'
import { ADMIN_OTP_LENGTH } from '../../../shared/utils/otp'

// Step 3 (only for accounts with two-step verification): after the password was typed, ask Pastil to SMS the code.
// Same answer shape as start.post.ts: expected failures are HTTP 200 { ok: false, message }.
const fail = (message: string) => ({ ok: false as const, message })

export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const body = await readBody<{ mobile?: string }>(event)
  const mobile = normalizeMobile(body?.mobile)

  if (tooMany(`code:ip:${clientIp(event)}`, 12, 10 * 60_000)) return fail('تلاش‌های زیاد؛ چند دقیقه بعد دوباره امتحان کنید.')
  if (!MOBILE.test(mobile)) return fail('شماره‌ی موبایل را مثل ۰۹۱۲۱۲۳۴۵۶۷ وارد کنید.')
  // At most 3 SMS per number per 10 minutes, on top of Pastil's own limit.
  if (tooMany(`otp:m:${mobile}`, 3, 10 * 60_000)) return fail('کد تأیید چند بار فرستاده شد؛ کمی بعد دوباره امتحان کنید.')

  try {
    if (!(await isAdminMobile(event, mobile))) return fail('این شماره دسترسی ادمین ندارد.')
    if ((await lookup(event, mobile)) !== 'twoFactor') return fail('این حساب کد پیامکی لازم ندارد.')
    const sent = await sendOtp(event, mobile)
    if (!sent.isSuccess) return fail(sent.messages?.[0]?.item1 || 'ارسال کد تأیید انجام نشد.')
    if (sent.data?.codeLength !== ADMIN_OTP_LENGTH) {
      return fail('پاستیل صدور کد ۶ رقمی ادمین را تأیید نکرد. نسخهٔ API و قالب پیامک ادمین را بررسی کنید.')
    }
    return { ok: true as const }
  } catch {
    return fail('اتصال به پاستیل برقرار نشد؛ کمی بعد دوباره امتحان کنید.')
  }
})
