import type { MarketingFilters } from './contracts.ts'
import { parseMarketingFilters, safeMarketingString } from './validation.ts'
export const savedMarketingBoards = ['overview', 'campaigns', 'funnel', 'economics', 'retention-quality'] as const
export type SavedMarketingBoard = typeof savedMarketingBoards[number]
export const savedMarketingLabels: Record<SavedMarketingBoard, string> = { overview: 'مدیریت کلان', campaigns: 'کانال و کمپین', funnel: 'قیف خرید و رزرو', economics: 'اقتصاد محصول و Vendor', 'retention-quality': 'بازگشت و کیفیت داده' }
export interface SavedMarketingSpec { board: SavedMarketingBoard; filters: MarketingFilters; range: { mode: 'fixed' } | { mode: 'rolling'; days: number } }
export interface SavedMarketingRevision { name: string; version: number; updatedAt: string; spec: SavedMarketingSpec }
export interface SavedMarketingReport extends SavedMarketingRevision { type: 'marketing'; id: string; createdAt: string; ownerUid: number; history: SavedMarketingRevision[] }
export interface SavedMarketingState { version: number; reports: SavedMarketingReport[] }
function object(raw: unknown): Record<string, unknown> { if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('marketing_invalid_saved'); return raw as Record<string, unknown> }
function only(row: Record<string, unknown>, keys: string[]) { if (Object.keys(row).some(key => !keys.includes(key))) throw Error('marketing_invalid_saved') }
export function parseSavedMarketingSpec(raw: unknown): SavedMarketingSpec {
  const row = object(raw); only(row, ['board', 'filters', 'range'])
  if (!savedMarketingBoards.includes(row.board as SavedMarketingBoard)) throw Error('marketing_invalid_saved')
  const filters = parseMarketingFilters(row.filters), range = object(row.range)
  if ((Date.parse(filters.to) - Date.parse(filters.from)) / 86400000 > 335) throw Error('marketing_invalid_saved')
  if (range.mode === 'fixed') { only(range, ['mode']); return { board: row.board as SavedMarketingBoard, filters, range: { mode: 'fixed' } } }
  only(range, ['mode', 'days'])
  if (range.mode !== 'rolling' || typeof range.days !== 'number' || !Number.isInteger(range.days) || range.days < 1 || range.days > 336) throw Error('marketing_invalid_saved')
  return { board: row.board as SavedMarketingBoard, filters, range: { mode: 'rolling', days: range.days } }
}
export function savedMarketingName(raw: unknown): string { return safeMarketingString(raw, 60) }
export function resolveSavedMarketingFilters(raw: unknown, now = new Date()): MarketingFilters {
  const spec = parseSavedMarketingSpec(raw)
  if (!Number.isFinite(now.getTime())) throw Error('marketing_invalid_saved')
  if (spec.range.mode === 'fixed') return spec.filters
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const to = ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)!.value).join('-')
  const from = new Date(Date.parse(to) - (spec.range.days - 1) * 86400000).toISOString().slice(0, 10)
  return parseMarketingFilters({ ...spec.filters, from, to })
}
export function validateSavedMarketingState(raw: unknown): SavedMarketingState {
  const state = object(raw); only(state, ['version', 'reports'])
  if (!Number.isSafeInteger(state.version) || Number(state.version) < 0 || !Array.isArray(state.reports) || state.reports.length > 20) throw Error('marketing_invalid_saved')
  const timestamp = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT/.test(value) && Number.isFinite(Date.parse(value))
  const ids = new Set<string>(), names = new Set<string>()
  const reports = state.reports.map(rawReport => {
    const row = object(rawReport); only(row, ['type', 'id', 'name', 'version', 'createdAt', 'updatedAt', 'ownerUid', 'spec', 'history'])
    const name = savedMarketingName(row.name)
    if (row.type !== 'marketing' || typeof row.id !== 'string' || !/^marketing_[A-Za-z0-9_-]{1,65}$/.test(row.id) || ids.has(row.id) || names.has(name) || !Number.isSafeInteger(row.ownerUid) || Number(row.ownerUid) < 0 || Number(row.ownerUid) > 2147483647 || !Number.isSafeInteger(row.version) || Number(row.version) < 1 || Number(row.version) > Number(state.version) || !timestamp(row.createdAt) || !timestamp(row.updatedAt) || !Array.isArray(row.history) || row.history.length > 10) throw Error('marketing_invalid_saved')
    ids.add(row.id); names.add(name)
    let previous = 0
    const history = row.history.map(rawRevision => { const revision = object(rawRevision); only(revision, ['name', 'version', 'updatedAt', 'spec']); if (!Number.isSafeInteger(revision.version) || Number(revision.version) <= previous || Number(revision.version) >= Number(row.version) || !timestamp(revision.updatedAt)) throw Error('marketing_invalid_saved'); previous = Number(revision.version); return { name: savedMarketingName(revision.name), version: Number(revision.version), updatedAt: revision.updatedAt as string, spec: parseSavedMarketingSpec(revision.spec) } })
    return { type: 'marketing' as const, id: row.id, name, version: Number(row.version), createdAt: row.createdAt as string, updatedAt: row.updatedAt as string, ownerUid: Number(row.ownerUid), spec: parseSavedMarketingSpec(row.spec), history }
  })
  return { version: Number(state.version), reports }
}
