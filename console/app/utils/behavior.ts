import { journeyErrorLabel, journeyInteractionLabel } from './journey'
import { eventLabels } from './dashboard'

export interface ReplayStep { at: string; name: string; page: string | null }
export interface ReplaySession { start: string; end: string; eventCount: number; steps: ReplayStep[] }
export interface ReplayReport { totalSessions: number; sessions: ReplaySession[] }
export interface HeatmapReport {
  pages: { page: string; events: number }[]
  page: string | null
  gridSize: number
  clicks: number
  plottedClicks: number
  cells: { column: number; row: number; clicks: number }[]
  scroll: { depth: number; sessions: number }[]
}

export const reportPeriods = [
  { value: 1, label: '۱ ساعت اخیر' }, { value: 6, label: '۶ ساعت اخیر' },
  { value: 24, label: '۲۴ ساعت اخیر' }, { value: 168, label: '۷ روز اخیر' },
]

export function behaviorEventLabel(name: string) {
  if (name === '$pageview') return 'بازدید صفحه'
  if (name === '$scroll') return 'اسکرول'
  const error = journeyErrorLabel(name)
  return error !== name ? error : eventLabels[name] ?? journeyInteractionLabel(name)
}

export function behaviorError(error: unknown) {
  const response = error as { statusCode?: number; statusMessage?: string; data?: { statusMessage?: string; data?: { requestId?: string } } }
  const code = response?.data?.statusMessage ?? response?.statusMessage
  const requestId = response?.data?.data?.requestId
  const reference = requestId ? ` شمارهٔ پیگیری ${requestId}` : ''
  if (code === 'journey_event_limit') return 'حجم رویدادها از سقف گزارش بیشتر است. بازهٔ کوتاه‌تر را انتخاب کن.'
  if (code === 'api_invalid_response') return 'آدرس API به سرویس گزارش‌گیری تارانتولا نمی‌رسد.'
  if (code === 'invalid_funnel') return 'تعداد مراحل یا بازهٔ زمانی قیف معتبر نیست.'
  if (code === 'invalid_activity_filters' || code === 'invalid_retention_days') return 'بازه، صفحه یا رویداد هدف معتبر نیست.'
  if (code === 'journey_read_timeout') return 'خواندن رویدادها در مهلت مقرر کامل نشد.' + reference
  if (response?.statusCode === 404) return 'نسخهٔ API متصل هنوز این گزارش را ارائه نمی‌کند.'
  if (response?.statusCode === 401 || response?.statusCode === 403) return 'دسترسی خواندن تأیید نشد.'
  return 'خواندن گزارش انجام نشد. سلامت اتصال API و ClickHouse را بررسی کن.' + reference
}
