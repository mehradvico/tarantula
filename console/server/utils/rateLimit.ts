import type { H3Event } from 'h3'

/** Small in-memory sliding-window limiter. One console process, so memory is enough; a restart resets it. */
const hits = new Map<string, number[]>()

export function tooMany(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (recent.length >= limit) {
    hits.set(key, recent)
    return true
  }
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k)
  }
  return false
}

export function clientIp(event: H3Event): string {
  // nginx overwrites X-Forwarded-For with the real peer address, so this cannot be spoofed by the caller.
  return getRequestIP(event, { xForwardedFor: true }) ?? 'unknown'
}
