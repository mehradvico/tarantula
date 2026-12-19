import { randomUUID } from 'node:crypto'
import { adminAction, establishAdmin, limitAdminAttempt, readAdminBody } from '../../utils/adminSession'
import { pastilPost, verifyPastilAdmin } from '../../utils/pastilAdmin'

export default defineEventHandler(async (event) => {
  const origin = adminAction(event)
  limitAdminAttempt('login')
  const { mobile, password, code } = await readAdminBody(event)
  if (typeof mobile !== 'string' || !/^09[0-9]{9}$/.test(mobile) || typeof password !== 'string' || !password.length || password.length > 256
    || (code !== undefined && (typeof code !== 'string' || !/^\d{4,8}$/.test(code)))) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_admin_request' })
  }
  const result = await pastilPost<{ isSuccess?: boolean; data?: { token?: string; firstName?: string; lastName?: string } }>('/api/Account/signin', {
    mobile, password, code: code ?? '', cartCode: '', isAdmin: true, rememberMe: false, deviceId: randomUUID(),
  })
  const token = result?.data?.token
  if (!result?.isSuccess || !token || !/^[A-Za-z0-9_.-]{40,12000}$/.test(token)) {
    throw createError({ statusCode: 401, statusMessage: 'admin_login_denied' })
  }
  const name = await verifyPastilAdmin(token, origin, result.data)
  let expires = 0
  try {
    // The provider has already authenticated this token and verified its grant.
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { exp?: number }
    if (Number.isSafeInteger(payload.exp) && payload.exp) expires = payload.exp * 1000
  } catch { /* An unsupported token has no usable expiration. */ }
  establishAdmin(event, name, expires, token)
  return { name }
})
