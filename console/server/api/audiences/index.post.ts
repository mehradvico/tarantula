import { assertSameOrigin } from '../../utils/origin'
import { saveAudience } from '../../utils/audienceDefinitions'

export default defineEventHandler(async event => {
  assertSameOrigin(event)
  const body = await readBody<Record<string, unknown>>(event)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  if (!name || name.length > 60 || /[<>\x00-\x1f\x7f]/.test(name)) throw createError({ statusCode: 400, statusMessage: 'invalid_audience_name' })
  const events = body?.events
  if (!Array.isArray(events) || !events.length || events.length > 6 || events.some(value => typeof value !== 'string'
    || value.length > 64 || ['$heartbeat','$page_engagement'].includes(value) || !/^\$?[A-Za-z][A-Za-z0-9_.:-]*$/.test(value)))
    throw createError({ statusCode: 400, statusMessage: 'invalid_events' })
  if ((body.days !== 7 && body.days !== 30) || (body.match !== 'all' && body.match !== 'any')
    || typeof body.minimum !== 'number' || !Number.isInteger(body.minimum) || body.minimum < 1 || body.minimum > 100)
    throw createError({ statusCode: 400, statusMessage: 'invalid_audience' })
  setHeader(event, 'Cache-Control', 'no-store')
  return await saveAudience(event, { name, events: [...new Set(events as string[])], days: body.days, match: body.match, minimum: body.minimum })
})
