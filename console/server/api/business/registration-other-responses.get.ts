import { assertMarketingScope, marketingScope } from '../../utils/marketingReport.ts'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'no-store')
  const scope = await marketingScope(event)
  const config = useRuntimeConfig(event)
  if (config.projectId !== 'pastil')
    throw createError({ statusCode: 403, statusMessage: 'project_not_connected' })

  const before = getQuery(event).before
  if (before !== undefined && (typeof before !== 'string' || !/^[1-9][0-9]{0,18}$/.test(before)))
    throw createError({ statusCode: 400, statusMessage: 'invalid_cursor' })

  try {
    const page = await $fetch(`${config.apiBase}/v1/business/registration-other-responses`, {
      query: { before },
      headers: { 'X-Tarantula-Read-Key': String(config.readKey) },
      timeout: 30000,
    })
    await assertMarketingScope(event, scope)
    return page
  } catch (error) {
    const statusCode = (error as { statusCode?: number }).statusCode ?? 502
    throw createError({ statusCode, statusMessage: 'registration_responses_unavailable' })
  }
})
