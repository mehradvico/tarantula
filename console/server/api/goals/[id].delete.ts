import { assertSameOrigin } from '../../utils/origin'
import { deleteGoal } from '../../utils/goalDefinitions'

export default defineEventHandler(async (event) => {
  assertSameOrigin(event)
  const id = String(getRouterParam(event, 'id') ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 400, statusMessage: 'invalid_goal_id' })
  await deleteGoal(event, id)
  setHeader(event, 'Cache-Control', 'no-store')
  return { ok: true }
})
