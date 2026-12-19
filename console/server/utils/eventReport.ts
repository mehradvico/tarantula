import type { H3Event } from 'h3'
import { requireAnalyticsJson } from './requireAnalyticsJson'

export async function eventReport<T = unknown>(event: H3Event, report: 'journey' | 'product-analytics' | 'behavior/sessions' | 'behavior/heatmap' | 'behavior/funnel') {
  const { apiBase, readKey } = useRuntimeConfig(event)
  const { hours, page, device, start, stages, minutes } = getQuery(event)
  if (hours !== undefined && (typeof hours !== 'string' || !/^\d{1,3}$/.test(hours) || Number(hours) < 1 || Number(hours) > 720)) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_hours' })
  }
  const filters = report === 'behavior/heatmap' ? { page, device }
    : report === 'behavior/funnel' ? { stages, minutes } : report === 'journey' ? { start } : {}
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
    const response = error as { statusCode?: number; statusMessage?: string; data?: { error?: string } }
    throw createError({ statusCode: response.statusCode ?? 502, statusMessage: response.data?.error ?? response.statusMessage ?? 'journey_unavailable' })
  }
}
