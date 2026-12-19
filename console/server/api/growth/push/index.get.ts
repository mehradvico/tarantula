import type { PushDelivery, PushList } from '../../../../app/utils/push'
import { adminBearer } from '../../../utils/adminSession'
import { hasPastilAction, pastilPermissions } from '../../../utils/pastilAdmin'
import { fetchPushList } from '../../../utils/push'
import { workspace } from '../../../utils/workspace'

export default defineEventHandler(async (event): Promise<PushList> => {
  const page = getQuery(event).page ?? '1'
  if (typeof page !== 'string' || !/^\d{1,5}$/.test(page) || Number(page) < 1) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_page' })
  }
  const bearer = adminBearer(event)
  const grants = await pastilPermissions(bearer)
  if (!hasPastilAction(grants, 'PushMessage', 'Get')) throw createError({ statusCode: 403, statusMessage: 'pastil_permission_denied' })
  const report = await fetchPushList(bearer, Number(page))
  const deliveries = workspace(event, 'push-deliveries')
  return {
    messages: report.messages.map(message => ({ ...message, delivery: deliveries.get<PushDelivery>(String(message.id))?.value })),
    total: report.total,
    permissions: {
      create: hasPastilAction(grants, 'PushMessage', 'Post'),
      edit: hasPastilAction(grants, 'PushMessage', 'Put'),
      broadcast: hasPastilAction(grants, 'PushBroadcast', 'Post'),
    },
  }
})
