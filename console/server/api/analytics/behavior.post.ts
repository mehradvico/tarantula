import { assertSameOrigin } from '../../utils/origin'

export default defineEventHandler(async event => {
  assertSameOrigin(event)
  const { apiBase, readKey } = useRuntimeConfig(event)
  const body = await readBody<Record<string, unknown>>(event)
  // Forward only report inputs. Project selection always comes from the server's private read key.
  const input = Object.fromEntries(['kind', 'days', 'events', 'windowMinutes', 'match', 'minimum'].map(key => [key, body?.[key]]))
  setHeader(event, 'Cache-Control', 'no-store')
  try {
    return await $fetch(`${apiBase}/v1/analytics/behavior`, {
      method: 'POST', body: input, headers: { 'X-Tarantula-Read-Key': String(readKey) }, timeout: 70000,
    })
  } catch (error) {
    const err = error as { statusCode?: number; data?: { error?: string } }
    throw createError({ statusCode: err.statusCode ?? 502,
      statusMessage: err.statusCode === 404 ? 'analytics_api_not_loaded' : err.data?.error ?? 'api_unreachable' })
  }
})
