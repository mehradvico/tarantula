import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'

const cookie = '__Host-tarantula-admin'
const lifetime = 20 * 60
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'lax', path: '/' } as const
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const sessions = new Map<string, { name: string; expires: number; bearer: string }>()
const attempts = new Map<string, { count: number; expires: number }>()

export function localDemo(event: H3Event) {
  const { readKey, apiBase, adminOrigin, localPreview } = useRuntimeConfig(event)
  const host = getRequestHeader(event, 'host') ?? ''
  if ((!import.meta.dev && String(localPreview) !== 'true') || adminOrigin || readKey !== 'rk_dev_local_only_secret'
    || !/^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host)) return false
  if (!loopback.has(event.node.req.socket?.remoteAddress ?? '')) return false
  if (getRequestHeader(event, 'forwarded') || getRequestHeader(event, 'x-forwarded-host') || getRequestHeader(event, 'x-forwarded-for')) return false
  try { return ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(String(apiBase)).hostname) }
  catch { return false }
}

export function adminOriginFor(event: H3Event) {
  const { adminOrigin, readKey } = useRuntimeConfig(event)
  try {
    const url = new URL(String(adminOrigin))
    if (url.protocol === 'https:' && url.origin === adminOrigin && readKey && !String(readKey).includes('_dev_local_only')) return url.origin
  } catch { /* Missing configuration is reported as an unavailable login. */ }
  throw createError({ statusCode: 503, statusMessage: 'admin_login_unconfigured' })
}

function activeSession(event: H3Event) {
  const id = getCookie(event, cookie)
  const session = id && /^[A-Za-z0-9_-]{43}$/.test(id) ? sessions.get(id) : undefined
  if (session && session.expires > Date.now()) return session
  if (id) sessions.delete(id)
  return null
}

export function currentAdmin(event: H3Event) {
  const session = activeSession(event)
  return session ? { name: session.name } : null
}

export function adminBearer(event: H3Event) {
  const bearer = activeSession(event)?.bearer
  if (!bearer) throw createError({ statusCode: localDemo(event) ? 503 : 401, statusMessage: 'pastil_admin_session_required' })
  return bearer
}

export function establishAdmin(event: H3Event, name: string, upstreamExpiry: number, bearer: string) {
  const now = Date.now()
  const maxAge = Math.min(lifetime, Math.floor((upstreamExpiry - now) / 1000))
  if (!Number.isFinite(maxAge) || maxAge < 1) throw createError({ statusCode: 401, statusMessage: 'admin_login_denied' })
  for (const [id, session] of sessions) if (session.expires <= now) sessions.delete(id)
  if (sessions.size >= 256) throw createError({ statusCode: 503, statusMessage: 'admin_session_limit' })
  clearAdmin(event)
  const id = randomBytes(32).toString('base64url')
  sessions.set(id, { name, expires: now + maxAge * 1000, bearer })
  setCookie(event, cookie, id, { ...cookieOptions, maxAge })
}

export function clearAdmin(event: H3Event) {
  const id = getCookie(event, cookie)
  if (!id) return
  sessions.delete(id)
  deleteCookie(event, cookie, cookieOptions)
}

export function adminAction(event: H3Event) {
  setHeader(event, 'Cache-Control', 'no-store')
  const origin = adminOriginFor(event)
  if (getRequestHeader(event, 'origin') !== origin) throw createError({ statusCode: 403, statusMessage: 'invalid_admin_origin' })
  return origin
}

export function limitAdminAttempt(kind: 'login' | 'otp') {
  const now = Date.now()
  const previous = attempts.get(kind)
  if (!previous || previous.expires <= now) {
    attempts.set(kind, { count: 1, expires: now + 60_000 })
    return
  }
  if (previous.count >= (kind === 'login' ? 45 : 12)) throw createError({ statusCode: 429, statusMessage: 'admin_login_throttled' })
  previous.count++
}

export async function readAdminBody(event: H3Event, maximum = 4096) {
  const media = getRequestHeader(event, 'content-type')?.split(';', 1)[0]?.trim()
  if (media !== 'application/json') throw createError({ statusCode: 415, statusMessage: 'expected_json' })
  let length = 0
  const chunks: Buffer[] = []
  for await (const chunk of event.node.req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    length += buffer.byteLength
    if (length > maximum) throw createError({ statusCode: 413, statusMessage: 'admin_body_limit' })
    chunks.push(buffer)
  }
  try {
    const payload: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) return payload as Record<string, unknown>
  } catch { /* Return a generic validation error. */ }
  throw createError({ statusCode: 400, statusMessage: 'invalid_admin_request' })
}
