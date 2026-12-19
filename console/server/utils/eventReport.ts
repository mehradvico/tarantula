import type { H3Event } from 'h3'
import { requireAnalyticsJson } from './requireAnalyticsJson'

type Report = 'journey' | 'product-analytics' | 'behavior/sessions' | 'behavior/heatmap' | 'behavior/funnel'
  | 'behavior/events' | 'behavior/retention' | 'behavior/vendor-traffic'

export async function eventReport<T = unknown>(event: H3Event, report: Report) {
  const { apiBase, readKey } = useRuntimeConfig(event)
  const { hours, days, page, device, start, stages, minutes, goal, vendor } = getQuery(event)
  if (hours !== undefined && (typeof hours !== 'string' || !/^\d{1,3}$/.test(hours) || Number(hours) < 1 || Number(hours) > 720)) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_hours' })
  }
  const filters = report === 'behavior/heatmap' ? { page, device }
    : report === 'behavior/funnel' ? { stages, minutes } : report === 'journey' ? { start }
      : report === 'behavior/events' ? { days, page, goal } : report === 'behavior/retention' ? { days }
        : report === 'behavior/vendor-traffic' ? { days, vendor } : {}
  if (Object.values(filters).some(value => value !== undefined && typeof value !== 'string')) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_report_filter' })
  }

  setHeader(event, 'Cache-Control', 'no-store')
  try {
    const result = await $fetch.raw<T>(`${String(apiBase).replace(/\/+$/, '')}/v1/${report}`, {
      query: { hours, ...filters },
      headers: { 'X-Tarantula-Read-Key': String(readKey) },
      redirect: 'error',
      retry: 0,
      timeout: 31_000,
    })
    return requireAnalyticsJson(result)
  } catch (error) {
    const response = error as { statusCode?: number; statusMessage?: string; data?: { error?: string }; response?: { headers: Headers } }
    const requestId = response.response?.headers.get('x-tarantula-request-id')
    throw createError({
      statusCode: response.statusCode ?? 502, statusMessage: response.data?.error ?? response.statusMessage ?? 'journey_unavailable',
      data: requestId && /^[a-zA-Z0-9:-]{1,80}$/.test(requestId) ? { requestId } : undefined,
    })
  }
}
