import { adminAction, limitAdminAttempt, readAdminBody } from '../../utils/adminSession'
import { pastilPost } from '../../utils/pastilAdmin'

export default defineEventHandler(async (event) => {
  adminAction(event)
  limitAdminAttempt('otp')
  const { mobile } = await readAdminBody(event)
  if (typeof mobile !== 'string' || !/^09[0-9]{9}$/.test(mobile)) throw createError({ statusCode: 400, statusMessage: 'invalid_admin_request' })
  await pastilPost('/api/Account/otp', { mobile, isAdmin: true })
  return { requested: true }
})
