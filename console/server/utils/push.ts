import { createHash } from 'node:crypto'
import type { PushMessage } from '../../app/utils/push'
import { pastilAdminRequest } from './pastilAdmin'

interface ProviderMessage extends PushMessage { deleted?: boolean; pushMessageType?: { name?: string; label?: string } }
export interface PushEnvelope<T> { isSuccess?: boolean; data?: T }
export const positiveId = (id: unknown): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0

export function sanitizePush(message: ProviderMessage): PushMessage {
  return {
    id: message.id, title: message.title, body: message.body, url: message.url ?? '', tag: message.tag ?? '',
    pictureId: message.pictureId, pushMessageTypeId: message.pushMessageTypeId, userId: message.userId ?? null,
    audience: message.pushMessageType?.name ?? message.pushMessageType?.label,
    sendDate: message.sendDate ?? null, autoSend: message.autoSend === true, recurrenceType: message.recurrenceType ?? 0,
    lastSentDate: message.lastSentDate,
  }
}

export function pushRevision(message: PushMessage) {
  const { id, title, body, url, tag, pictureId, pushMessageTypeId, userId, sendDate, autoSend, recurrenceType, lastSentDate } = message
  return createHash('sha256').update(JSON.stringify([
    id, title, body, url, tag, pictureId, pushMessageTypeId, userId, sendDate, autoSend, recurrenceType, lastSentDate,
  ])).digest('hex')
}

export async function fetchPush(bearer: string, id: number) {
  const upstream = await pastilAdminRequest<PushEnvelope<ProviderMessage>>(bearer, `/api/Admin/PushMessage/${id}`)
  if (!upstream?.isSuccess || !upstream.data || upstream.data.deleted || upstream.data.id !== id) {
    throw createError({ statusCode: 404, statusMessage: 'push_message_not_found' })
  }
  return sanitizePush(upstream.data)
}

export async function fetchAudiences(bearer: string) {
  type CodeList = { list?: { id: number; name: string; label?: string }[] }
  const response = await pastilAdminRequest<CodeList & PushEnvelope<CodeList>>(bearer, '/api/Admin/Code', 'GET', {
    query: { codeGroupLabel: 'PushMessageType', available: true, pageIndex: 1, pageSize: 100 },
  })
  const items = (response?.data ?? response)?.list
  if (!Array.isArray(items)) throw createError({ statusCode: 502, statusMessage: 'push_audiences_unavailable' })
  return items.filter(item => positiveId(item.id) && typeof item.name === 'string').map(({ id, name }) => ({ id, name }))
}

export async function fetchPushList(bearer: string, page: number) {
  type MessageList = { list?: ProviderMessage[]; totalCount?: number }
  const response = await pastilAdminRequest<MessageList & PushEnvelope<MessageList>>(bearer, '/api/Admin/PushMessage', 'GET', {
    query: { PageIndex: page, PageSize: 25 },
  })
  const root = response?.data ?? response
  if (!Array.isArray(root?.list)) throw createError({ statusCode: 502, statusMessage: 'push_messages_unavailable' })
  return { messages: root.list.filter(item => !item.deleted && positiveId(item.id)).map(sanitizePush), total: root.totalCount ?? root.list.length }
}
