import { requireAnalyticsJson } from '../../utils/requireAnalyticsJson'

// Business data proxy: the browser never sees the secret read key.
const SECTIONS = new Set(['overview', 'users', 'vendors', 'sales', 'status', 'sql'])

export default defineEventHandler(async (event) => {
  const section = String(getRouterParam(event, 'section') ?? '')
  if (!SECTIONS.has(section)) {
    throw createError({ statusCode: 404, statusMessage: 'unknown_section' })
  }

  const { apiBase, readKey } = useRuntimeConfig(event)
  const { kind, report, days } = getQuery(event)
  const url = new URL(`${String(apiBase).replace(/\/+$/, '')}/v1/business/${section}`)
  if (section === 'vendors' && typeof kind === 'string' && kind) url.searchParams.set('kind', kind)
  if (section === 'sql') {
    if (typeof report !== 'string' || (days !== undefined && typeof days !== 'string')) {
      throw createError({ statusCode: 400, statusMessage: 'invalid_sql_preset' })
    }
    url.searchParams.set('report', report)
    if (days !== undefined) url.searchParams.set('days', days)
  }

  setHeader(event, 'Cache-Control', 'no-store')
  try {
    const result = await $fetch.raw(url.toString(), {
      headers: { 'X-Tarantula-Read-Key': String(readKey) },
      redirect: 'error',
      retry: 0,
      timeout: section === 'status' ? 8000 : 26000,
    })
    return requireAnalyticsJson(result)
  } catch (e) {
    // Pass the API's own error code through (for example business_not_connected) instead of a generic 500.
    const err = e as { statusCode?: number; statusMessage?: string; data?: { error?: string } }
    throw createError({ statusCode: err.statusCode ?? 502, statusMessage: err.data?.error ?? err.statusMessage ?? 'api_unreachable' })
  }
})
