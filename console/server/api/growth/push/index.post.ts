import type { PushDelivery } from '../../../../app/utils/push'
import { adminBearer, adminAction, readAdminBody } from '../../../utils/adminSession'
import { hasPastilAction, pastilAdminRequest, pastilPermissions } from '../../../utils/pastilAdmin'
import { fetchAudiences, fetchPush, positiveId, pushRevision, type PushEnvelope } from '../../../utils/push'
import { workspace } from '../../../utils/workspace'

const notificationLanguage = /[\u0621-\u063a\u0641-\u064a\u067e\u0686\u0698\u06a9\u06af\u06cc]/

function isLink(url: string) {
  if (!url) return true
  if (/^[\/](?![\/\\])/.test(url) && !/[\\\s]/.test(url)) return true
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
  } catch { return false }
}

export default defineEventHandler(async event => {
  adminAction(event)
  const bearer = adminBearer(event)
  const input = await readAdminBody(event, 8192)
  const grants = await pastilPermissions(bearer)
  const denied = () => createError({ statusCode: 403, statusMessage: 'pastil_permission_denied' })
  if (!hasPastilAction(grants, 'PushMessage', 'Get')) throw denied()
  const { action, id } = input
  if (action === 'create' || action === 'edit') {
    if (!hasPastilAction(grants, 'PushMessage', action === 'create' ? 'Post' : 'Put')) throw denied()
    const { title, body, url, tag, pictureId, pushMessageTypeId, userId, sendDate, autoSend, recurrenceType } = input
    if (typeof title !== 'string' || title.trim().length > 100 || !notificationLanguage.test(title)
      || typeof body !== 'string' || body.trim().length > 400 || !notificationLanguage.test(body)
      || typeof url !== 'string' || url.length > 1000 || !isLink(url)
      || typeof tag !== 'string' || tag.length > 64 || !positiveId(pictureId) || !positiveId(pushMessageTypeId)
      || (userId !== null && !positiveId(userId)) || (sendDate !== null && (typeof sendDate !== 'string' || !Number.isFinite(Date.parse(sendDate))))
      || typeof autoSend !== 'boolean' || typeof recurrenceType !== 'number' || ![0, 1, 2, 3, 4].includes(recurrenceType)
      || autoSend && (recurrenceType === 0 || !sendDate)) throw createError({ statusCode: 400, statusMessage: 'invalid_push_message' })
    const current = action === 'edit' && positiveId(id) ? await fetchPush(bearer, id) : undefined
    if (action === 'edit' && (!current || input.revision !== pushRevision(current))) {
      throw createError({ statusCode: 409, statusMessage: 'push_message_changed' })
    }
    if (current?.pushMessageTypeId !== pushMessageTypeId) {
      if (!hasPastilAction(grants, 'Code', 'Get')) throw denied()
      if (!(await fetchAudiences(bearer)).some(item => item.id === pushMessageTypeId)) {
        throw createError({ statusCode: 400, statusMessage: 'invalid_push_audience' })
      }
    }
    const upstream = await pastilAdminRequest<PushEnvelope<{ id: number }>>(bearer, '/api/Admin/PushMessage', action === 'create' ? 'POST' : 'PUT', {
      body: { id: current?.id ?? 0, title: title.trim(), body: body.trim(), url, tag, pictureId, pushMessageTypeId, userId, sendDate, autoSend, recurrenceType },
    })
    if (upstream?.isSuccess !== true) throw createError({ statusCode: 422, statusMessage: 'pastil_push_save_rejected' })
    return { id: current?.id ?? upstream.data?.id, saved: true }
  }

  if (!positiveId(id) || (action !== 'preview' && action !== 'broadcast')) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_push_action' })
  }
  const prepared = await fetchPush(bearer, id)
  const revision = pushRevision(prepared)
  if (action === 'preview') return { prepared, revision }
  if (!hasPastilAction(grants, 'PushBroadcast', 'Post')) throw denied()
  if (input.revision !== revision || input.confirm !== 'send' || prepared.sendDate || prepared.autoSend || prepared.lastSentDate) {
    throw createError({ statusCode: 409, statusMessage: 'push_preview_changed_or_scheduled' })
  }
  const deliveries = workspace(event, 'push-deliveries')
  const deliveryId = String(id)
  const previous = deliveries.get<PushDelivery>(deliveryId)
  if (previous && previous.value.state !== 'rejected') throw createError({ statusCode: 409, statusMessage: 'push_already_requested' })
  const startedAt = new Date().toISOString()
  const entry = deliveries.save<PushDelivery>(deliveryId, previous?.revision ?? 0, { startedAt, state: 'sending' })
  let upstream: PushEnvelope<Required<Pick<PushDelivery, 'sent' | 'failed' | 'fcmAccepted' | 'webPushAccepted'>>>
  try {
    upstream = await pastilAdminRequest(bearer, '/api/Admin/PushBroadcast', 'POST', { body: { pushMessageId: id } })
  } catch {
    deliveries.save<PushDelivery>(deliveryId, entry.revision, { startedAt, state: 'unknown' })
    throw createError({ statusCode: 502, statusMessage: 'push_delivery_unknown' })
  }
  const counts = upstream?.data
  const validCounts = counts && [counts.sent, counts.failed, counts.fcmAccepted, counts.webPushAccepted]
    .every(value => Number.isSafeInteger(value) && value >= 0)
  const state = upstream?.isSuccess === false ? 'rejected' : upstream?.isSuccess === true && validCounts ? 'accepted' : 'unknown'
  const delivery = deliveries.save<PushDelivery>(deliveryId, entry.revision, {
    startedAt, state, ...(state === 'accepted' && counts
      ? { sent: counts.sent, failed: counts.failed, fcmAccepted: counts.fcmAccepted, webPushAccepted: counts.webPushAccepted } : {}),
  }).value
  if (state === 'rejected') throw createError({ statusCode: 422, statusMessage: 'push_provider_rejected' })
  if (state === 'unknown') throw createError({ statusCode: 502, statusMessage: 'push_delivery_unknown' })
  return { delivery }
})
