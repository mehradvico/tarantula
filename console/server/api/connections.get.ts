import { requireAnalyticsJson } from '../utils/requireAnalyticsJson'

type Status = 'ready' | 'unavailable' | 'not_connected' | 'unauthorized' | 'not_supported' | 'read_failed' | 'invalid_response' | 'range_limited'
type Connections = Record<'api' | 'business' | 'events' | 'commerce', Status>

export default defineEventHandler(async (event): Promise<Connections> => {
  const { apiBase, readKey } = useRuntimeConfig(event)
  const base = String(apiBase).replace(/\/+$/, '')
  setHeader(event, 'Cache-Control', 'no-store')
  try {
    const response = await $fetch.raw<{ status?: string }>(`${base}/health`, { timeout: 3500, retry: 0, redirect: 'error' })
    if (requireAnalyticsJson(response).status !== 'ok') throw createError({ statusCode: 502, statusMessage: 'api_invalid_response' })
  } catch (failure) {
    const api = (failure as { statusMessage?: string }).statusMessage === 'api_invalid_response' ? 'invalid_response' : 'unavailable'
    return { api, business: 'unavailable', events: 'unavailable', commerce: 'unavailable' }
  }

  const check = async (path: string, supported: (data: Record<string, unknown>) => boolean): Promise<Status> => {
    try {
      const response = await $fetch.raw<Record<string, unknown>>(`${base}${path}`, {
        headers: { 'X-Tarantula-Read-Key': String(readKey) }, retry: 0, timeout: 8500, redirect: 'error',
      })
      const data = requireAnalyticsJson(response)
      return supported(data) ? 'ready' : 'not_supported'
    } catch (failure) {
      const error = failure as { statusCode?: number; statusMessage?: string; data?: { error?: string } }
      const code = error.data?.error ?? error.statusMessage
      if (code === 'business_not_connected') return 'not_connected'
      if (code === 'business_read_failed') return 'read_failed'
      if (code === 'journey_event_limit') return 'range_limited'
      if (code === 'api_invalid_response') return 'invalid_response'
      if (error.statusCode === 404) return 'not_supported'
      if (error.statusCode === 401 || error.statusCode === 403) return 'unauthorized'
      return 'unavailable'
    }
  }
  const [business, events, commerce] = await Promise.all([
    check('/v1/business/status', data => data.status === 'connected'),
    check('/v1/journey?hours=1', data => Array.isArray(data.entries)),
    check('/v1/product-analytics?hours=1', data => Boolean(data.booking) && Array.isArray(data.checkoutOutcomes)),
  ])
  return { api: 'ready', business, events, commerce }
})
