import type { H3Event } from 'h3'

/** Extra CSRF guard on top of the SameSite=Strict cookie: a state-changing request must come from this same site. */
export function assertSameOrigin(event: H3Event) {
  const origin = getRequestHeader(event, 'origin')
  // Same-origin fetches from older browsers may omit it; SameSite=Strict still protects the cookie.
  if (!origin) return
  const host = getRequestHeader(event, 'x-forwarded-host') ?? getRequestHeader(event, 'host')
  let originHost = ''
  try {
    originHost = new URL(origin).host
  } catch {
    // Invalid origin: rejected below.
  }
  if (!host || originHost !== host) throw createError({ statusCode: 403, statusMessage: 'bad_origin' })
}
