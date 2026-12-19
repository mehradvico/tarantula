// Keep the project's read key on the server; the browser only requests aggregate data.
export default defineEventHandler(async (event) => {
  const { apiBase, readKey } = useRuntimeConfig(event)
  const query = getQuery(event)
  const url = new URL(`${apiBase}/v1/analytics/events`)
  if (typeof query.days === 'string') url.searchParams.set('days', query.days)
  if (typeof query.page === 'string' && query.page) url.searchParams.set('page', query.page)

  setHeader(event, 'Cache-Control', 'no-store')
  try {
    return await $fetch(url.toString(), { headers: { 'X-Tarantula-Read-Key': String(readKey) } })
  } catch (e) {
    const err = e as { statusCode?: number; data?: { error?: string } }
    const code = err.statusCode === 404 ? 'analytics_api_not_loaded' : err.data?.error ?? 'api_unreachable'
    throw createError({ statusCode: err.statusCode ?? 502, statusMessage: code })
  }
})
