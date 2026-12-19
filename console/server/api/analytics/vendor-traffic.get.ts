import { requireEligibleVendor } from '../../utils/vendorEligibility'
export default defineEventHandler(async (event) => {
  const { apiBase, readKey } = useRuntimeConfig(event)
  const query = getQuery(event)
  await requireEligibleVendor(event, query.kind, query.vendorId)
  const url = new URL(`${apiBase}/v1/analytics/vendor-traffic`)
  for (const key of ['days', 'kind', 'vendorId']) {
    if (typeof query[key] === 'string') url.searchParams.set(key, query[key])
  }
  setHeader(event, 'Cache-Control', 'no-store')
  try {
    return await $fetch(url.toString(), { headers: { 'X-Tarantula-Read-Key': String(readKey) } })
  } catch (error) {
    const err = error as { statusCode?: number; data?: { error?: string } }
    throw createError({ statusCode: err.statusCode ?? 502,
      statusMessage: err.statusCode === 404 ? 'analytics_api_not_loaded' : err.data?.error ?? 'api_unreachable' })
  }
})
