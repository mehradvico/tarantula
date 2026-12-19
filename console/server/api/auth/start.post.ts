import { MOBILE, isAdminMobile, lookup, normalizeMobile } from '../../utils/pastilAuth'
import { clientIp, tooMany } from '../../utils/rateLimit'
import { assertSameOrigin } from '../../utils/origin'

// Step 1: the admin types their mobile number. We check it belongs to a Pastil admin and, when the account uses
// two-step verification, ask Pastil to send the SMS code. Nothing here reveals whether a number is a customer.
//
// Expected failures answer HTTP 200 with { ok: false, message }, like Pastil's own API: the CDN in front of this
// site replaces the body of every 4xx answer with its own HTML page, which would hide the message from the form.
const DENIED = 'این شماره دسترسی ادمین ندارد یا یافت نشد.'
const TOO_MANY = 'تلاش‌های زیاد؛ چند دقیقه بعد دوباره امتحان کنید.'
const fail = (message: string) => ({ ok: false as const, message })

export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const body = await readBody<{ mobile?: string }>(event)
  const mobile = normalizeMobile(body?.mobile)

  if (tooMany(`start:ip:${clientIp(event)}`, 12, 10 * 60_000) || tooMany(`start:m:${mobile}`, 6, 10 * 60_000)) return fail(TOO_MANY)
  if (!MOBILE.test(mobile)) return fail('شماره‌ی موبایل را مثل ۰۹۱۲۱۲۳۴۵۶۷ وارد کنید.')

  try {
    if (!(await isAdminMobile(event, mobile))) return fail(DENIED)

    const kind = await lookup(event, mobile)
    if (kind === 'locked') return fail('این حساب مسدود است.')
    if (kind === 'other') return fail(DENIED)

    // The SMS code is sent later (api/auth/code), after the password step.
    return { ok: true as const, twoFactor: kind === 'twoFactor' }
  } catch {
    return fail('اتصال به پاستیل برقرار نشد؛ کمی بعد دوباره امتحان کنید.')
  }
})
