import { assertSameOrigin } from '../../utils/origin'
import { clearSession } from '../../utils/session'

export default defineEventHandler((event) => {
  assertSameOrigin(event)
  clearSession(event)
  return { ok: true }
})
