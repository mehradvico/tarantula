import type { H3Event } from 'h3'

/**
 * Talks to Pastil's own account API. Tarantula never sees or stores a password: it forwards what the admin typed, asks
 * "may this person use the admin area?", and throws away the Pastil token again.
 *
 * Side effect to know about: a Pastil sign-in ends that person's other sessions of the SAME kind. We sign in as a normal
 * client (not as the panel), so an admin who logs into Tarantula is signed out of the Pastil webapp/app, not of the panel.
 */
interface PastilResult<T = unknown> {
  isSuccess: boolean
  code: number
  messages?: { item1: string; item2: string }[]
  data?: T
}

interface SignInData { token: string; userId: number; firstName?: string; lastName?: string }
interface Actions { canLoginToTarantula?: boolean; isFullAccess: boolean; items?: unknown[] }

export const MOBILE = /^09\d{9}$/

/** Persian and Arabic digits to English, then trims. */
export function normalizeMobile(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim()
}

export const firstMessage = (r: PastilResult): string => r.messages?.find((m) => m.item1)?.item1 ?? ''

async function call<T>(event: H3Event, path: string, init: RequestInit & { token?: string } = {}): Promise<PastilResult<T>> {
  const base = String(useRuntimeConfig(event).pastilApi).replace(/\/$/, '')
  // Accept-Language: fa like the Pastil webapp sends, so the answer's messages come back in Persian.
  const headers: Record<string, string> = { accept: 'application/json', 'accept-language': 'fa' }
  if (init.body) headers['content-type'] = 'application/json'
  if (init.token) headers.authorization = `Bearer ${init.token}`
  let res: Response
  try {
    res = await fetch(`${base}${path}`, { method: init.method, body: init.body, headers, signal: AbortSignal.timeout(15000) })
  } catch (e) {
    console.error('[pastil]', path, 'unreachable:', (e as Error).message)
    throw createError({ statusCode: 502, statusMessage: 'pastil_unreachable' })
  }
  if (res.status === 429) return { isSuccess: false, code: 429, messages: [{ item1: 'تلاش‌های زیاد؛ چند دقیقه بعد دوباره امتحان کنید.', item2: '' }] }
  const text = await res.text()
  try {
    return JSON.parse(text) as PastilResult<T>
  } catch {
    // Not JSON (a CDN or proxy page, for instance). Log the shape only: never the body of an auth call.
    console.error('[pastil]', path, 'answered HTTP', res.status, 'with', res.headers.get('content-type'), `(${text.length} bytes)`)
    throw createError({ statusCode: 502, statusMessage: 'pastil_bad_answer' })
  }
}

/** Checks eligibility for direct Tarantula login before starting the password or SMS flow. */
export async function isAdminMobile(event: H3Event, mobile: string): Promise<boolean> {
  const r = await call(event, `/api/Account/userrole?forTarantula=true&mobile=${encodeURIComponent(mobile)}`)
  return r.isSuccess === true && r.code === 0
}

export type Lookup = 'oneFactor' | 'twoFactor' | 'locked' | 'other'

export async function lookup(event: H3Event, mobile: string): Promise<Lookup> {
  const r = await call(event, '/api/Account/userdetail', { method: 'POST', body: JSON.stringify({ mobile }) })
  if (r.code === 2) return 'oneFactor'
  if (r.code === 3) return 'twoFactor'
  if (r.code === 4) return 'locked'
  return 'other'
}

export function sendOtp(event: H3Event, mobile: string): Promise<PastilResult<{ codeLength: number }>> {
  return call(event, '/api/Account/otp', { method: 'POST', body: JSON.stringify({ mobile, isAdmin: true }) })
}

/** Pastil accepts the SMS code in signin only after CheckOtp has marked it as verified (the panel does the same). */
export async function checkOtp(event: H3Event, mobile: string, code: string): Promise<PastilResult> {
  return call(event, '/api/Account/CheckOtp', { method: 'POST', body: JSON.stringify({ mobile, code }) })
}

export async function signIn(event: H3Event, mobile: string, password: string, code: string): Promise<PastilResult<SignInData>> {
  return call<SignInData>(event, '/api/Account/signin', {
    method: 'POST',
    // IsAdmin is deliberately false: see the note at the top of this file.
    body: JSON.stringify({ mobile, password, code: code || null, isAdmin: false, isSiteAdmin: false, rememberMe: false }),
  })
}

/** Rechecks direct-login access with the authenticated account before issuing a console session. */
export async function hasAdminAccess(event: H3Event, token: string): Promise<boolean> {
  const r = await call<Actions>(event, '/api/EndUser/PermissionMenu/Actions', { token })
  if (r.isSuccess !== true || !r.data) return false
  if (r.data.canLoginToTarantula !== undefined) return r.data.canLoginToTarantula === true
  // Existing Pastil releases report only the admin action list.
  return r.data.isFullAccess === true || (r.data.items?.length ?? 0) > 0
}

export async function signOut(event: H3Event, token: string): Promise<void> {
  try {
    await call(event, '/api/Account/signout', { method: 'POST', token })
  } catch {
    // Best effort: the token expires by itself.
  }
}
