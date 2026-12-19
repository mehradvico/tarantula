import { authRequired, readSession } from '../utils/session'

// The real gate: every data route needs a valid console session. Pages and static files are public on purpose
// (the login page itself must load), but they contain no data: all data comes from /api/*.
export default defineEventHandler((event) => {
  const path = getRequestURL(event).pathname
  if (!path.startsWith('/api/')) return
  setHeader(event, 'Cache-Control', 'no-store')
  if (path.startsWith('/api/auth/')) return
  if (!authRequired()) return
  if (!readSession(event)) {
    throw createError({ statusCode: 401, statusMessage: 'unauthenticated' })
  }
})
