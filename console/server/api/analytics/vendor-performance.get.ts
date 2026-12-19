export default defineEventHandler(async (event) => {
  const { apiBase, readKey } = useRuntimeConfig(event)
  const query = getQuery(event)
  const url = new URL(`${apiBase}/v1/analytics/vendor-performance`)
  for (const key of ['days', 'kind']) {
    const value = query[key]
    if (typeof value === 'string') url.searchParams.set(key, value)
  }
  setHeader(event, 'Cache-Control', 'no-store')
  try {
    const report = await $fetch<{ eligibilityFiltered?: boolean; businessAvailable: boolean; products: { resolved: boolean }[]; [key: string]: unknown }>(url.toString(), { headers: { 'X-Tarantula-Read-Key': String(readKey) } })
    if (report.eligibilityFiltered !== true) throw createError({ statusCode: 503, statusMessage: 'analytics_eligibility_update_required' })
    return { ...report, products: report.businessAvailable ? report.products.filter(row => row.resolved) : [] }
  } catch (error) {
    const err = error as { statusCode?: number; statusMessage?: string; data?: { error?: string } }
    if (err.statusMessage === 'analytics_eligibility_update_required') throw error
    throw createError({ statusCode: err.statusCode ?? 502,
      statusMessage: err.statusCode === 404 ? 'analytics_api_not_loaded' : err.data?.error ?? 'api_unreachable' })
  }
})
