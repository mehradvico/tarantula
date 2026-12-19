export default defineEventHandler(async (event) => {
  const { apiBase, readKey } = useRuntimeConfig(event)
  const days = getQuery(event).days
  const url = new URL(`${apiBase}/v1/analytics/acquisition`)
  if (typeof days === 'string') url.searchParams.set('days', days)

  setHeader(event, 'Cache-Control', 'no-store')
  try {
    return await $fetch(url.toString(), { headers: { 'X-Tarantula-Read-Key': String(readKey) } })
  } catch (error) {
    const err = error as { statusCode?: number; data?: { error?: string } }
    const code = err.statusCode === 404 ? 'analytics_api_not_loaded' : err.data?.error ?? 'api_unreachable'
    throw createError({ statusCode: err.statusCode ?? 502, statusMessage: code })
  }
})
