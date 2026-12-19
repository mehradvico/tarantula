import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

/**
 * The console's own session: a signed, httpOnly cookie. Nothing from Pastil is stored (no Pastil token, no password):
 * Pastil only answers "these credentials belong to an admin", and Tarantula remembers just who it was and until when.
 * Revoke every session at once by changing NUXT_SESSION_SECRET.
 */
export interface Session {
  /** Pastil user id of the admin. */
  uid: number
  name: string
  /** Expiry, seconds since epoch. */
  exp: number
}

const COOKIE = 'tk_session'
export const SESSION_HOURS = 12

// Local development has no login (it only listens on localhost). Anything built for production always requires it.
export function authRequired(): boolean {
  return !import.meta.dev || process.env.NUXT_AUTH_REQUIRED === 'true'
}

let devSecret: string | null = null

function secret(event: H3Event): string {
  const configured = String(useRuntimeConfig(event).sessionSecret ?? '')
  if (configured.length >= 32) return configured
  if (import.meta.dev) return (devSecret ??= randomBytes(32).toString('hex'))
  // Fail closed: a server without a proper secret must not accept or issue sessions.
  throw createError({ statusCode: 500, statusMessage: 'session_secret_missing' })
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url')

function mac(event: H3Event, payload: string): Buffer {
  return createHmac('sha256', secret(event)).update(payload).digest()
}

export function issueSession(event: H3Event, session: Omit<Session, 'exp'>) {
  const full: Session = { ...session, exp: Math.floor(Date.now() / 1000) + SESSION_HOURS * 3600 }
  const payload = b64(JSON.stringify(full))
  const proto = getRequestHeader(event, 'x-forwarded-proto') ?? getRequestURL(event).protocol.replace(':', '')
  setCookie(event, COOKIE, `${payload}.${b64(mac(event, payload))}`, {
    httpOnly: true,
    sameSite: 'strict',
    secure: proto === 'https',
    path: '/',
    maxAge: SESSION_HOURS * 3600,
  })
}

export function clearSession(event: H3Event) {
  deleteCookie(event, COOKIE, { path: '/' })
}

export function readSession(event: H3Event): Session | null {
  const raw = getCookie(event, COOKIE)
  if (!raw) return null
  const [payload, signature] = raw.split('.')
  if (!payload || !signature) return null

  const expected = mac(event, payload)
  const given = Buffer.from(signature, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Session
    return Number.isFinite(session.uid) && session.exp > Date.now() / 1000 ? session : null
  } catch {
    return null
  }
}
