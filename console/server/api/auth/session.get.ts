import { adminOriginFor, currentAdmin, localDemo } from '../../utils/adminSession'

export default defineEventHandler(event => {
  setHeader(event, 'Cache-Control', 'no-store')
  if (localDemo(event)) return { mode: 'demo', admin: null }
  adminOriginFor(event)
  return { mode: 'pastil', admin: currentAdmin(event) }
})
