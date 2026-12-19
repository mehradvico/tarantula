import { adminOriginFor, currentAdmin, localDemo } from '../utils/adminSession'

const publicAuth = new Set(['/api/auth/session', '/api/auth/login', '/api/auth/otp', '/api/auth/logout'])

export default defineEventHandler(event => {
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/')) return
  setHeader(event, 'Cache-Control', 'no-store')
  if (publicAuth.has(path) || localDemo(event)) return
  adminOriginFor(event)
  if (!currentAdmin(event)) throw createError({ statusCode: 401, statusMessage: 'admin_session_required' })
})
