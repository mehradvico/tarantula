import { adminBearer } from '../../../utils/adminSession'
import { hasPastilAction, pastilPermissions } from '../../../utils/pastilAdmin'
import { fetchAudiences } from '../../../utils/push'

export default defineEventHandler(async event => {
  const bearer = adminBearer(event)
  const grants = await pastilPermissions(bearer)
  if (!hasPastilAction(grants, 'Code', 'Get') || !hasPastilAction(grants, 'PushMessage', 'Get')) {
    throw createError({ statusCode: 403, statusMessage: 'pastil_permission_denied' })
  }
  return fetchAudiences(bearer)
})
