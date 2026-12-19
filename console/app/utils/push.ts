export interface PushMessage {
  id: number
  title: string
  body: string
  url: string
  tag: string
  pictureId: number
  pushMessageTypeId: number
  audience?: string
  userId: number | null
  sendDate: string | null
  autoSend: boolean
  recurrenceType: number
  lastSentDate?: string | null
  delivery?: PushDelivery
}

export interface PushDelivery {
  state: 'sending' | 'accepted' | 'unknown' | 'rejected'
  startedAt: string
  sent?: number
  failed?: number
  fcmAccepted?: number
  webPushAccepted?: number
}

export interface PushList {
  messages: PushMessage[]
  total: number
  permissions: { create: boolean; edit: boolean; broadcast: boolean }
}
