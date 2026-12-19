import { assertSameOrigin } from '../../utils/origin'
import { createGoal } from '../../utils/goalDefinitions'

const EVENT_NAME = /^\$?[A-Za-z][A-Za-z0-9_.:-]*$/

export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const body = await readBody<{ name?: string; eventName?: string }>(event)
  const name = String(body?.name ?? '').trim()
  const eventName = String(body?.eventName ?? '').trim()
  if (!name || name.length > 60 || /[<>\r\n]/.test(name))
    throw createError({ statusCode: 400, statusMessage: 'invalid_goal_name' })
  if (!EVENT_NAME.test(eventName) || eventName.length > 64 || ['$heartbeat','$page_engagement'].includes(eventName))
    throw createError({ statusCode: 400, statusMessage: 'invalid_event_name' })

  setHeader(event, 'Cache-Control', 'no-store')
  return await createGoal(event, name, eventName)
})
