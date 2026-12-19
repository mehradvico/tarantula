import { authRequired, readSession } from '../../utils/session'

export default defineEventHandler((event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  if (!authRequired()) return { authenticated: true, required: false, name: 'مدیر پلتفرم' }
  const session = readSession(event)
  if (!session) throw createError({ statusCode: 401, statusMessage: 'unauthenticated' })
  return { authenticated: true, required: true, name: session.name }
})
