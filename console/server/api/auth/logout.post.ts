import { adminAction, clearAdmin } from '../../utils/adminSession'

export default defineEventHandler(event => {
  adminAction(event)
  clearAdmin(event)
  return { ok: true }
})
