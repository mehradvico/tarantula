export interface SnapshotHeader { schemaVersion: 1 | 2; projectId: string; version: number; publishedAt: string }
type ConditionName = 'countries' | 'languages' | 'appVersions'
export type Conditions = Record<ConditionName, string[]>
export interface GrowthTarget { key: string; enabled: boolean; rollout: number; salt: string; conditions: Conditions }
export interface GrowthFlag extends GrowthTarget { value: string | number | boolean }
export interface GrowthMessage extends GrowthTarget {
  name: string; trigger: string; goal: string; kind: 'banner' | 'dialog'; title: string; body: string;
  actionLabel: string; href: string; priority: number; perSession: number; maxLifetime: number;
  cooldownHours: number; windowHours: number; audience?: 'viewed_item_without_cart'; startsAt?: string; endsAt?: string;
}
export type GrowthSpec = { flags: GrowthFlag[] } | { messages: GrowthMessage[] }
export type GrowthSnapshot = SnapshotHeader & GrowthSpec
export type GrowthKind = 'config' | 'messages'

export const isGrowthObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
export const isGrowthKey = (value: unknown): value is string => typeof value === 'string'
  && /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value)
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
const text = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length <= limit && !/[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)
export function growthTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.exec(value)
  if (!match) return false
  const [, y, m, d, h, min, s, zone] = match
  const year = Number(y)
  const month = Number(m)
  const day = Number(d)
  if (year < 2000 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()
    || Number(h) > 23 || Number(min) > 59 || Number(s ?? 0) > 59 || !zone) return false
  const offset = zone === 'Z' ? 0 : Number(zone.slice(1, 3)) * 60 + Number(zone.slice(4))
  return offset <= 840 && (zone === 'Z' || Number(zone.slice(4)) <= 59) && Number.isFinite(Date.parse(value))
}
const isEvent = (value: unknown): value is string => typeof value === 'string' && value.length <= 64
  && /^\$?[A-Za-z][A-Za-z0-9_.:-]*$/.test(value) && !value.startsWith('in_app_')
  && !['$heartbeat', '$page_engagement', 'experiment_exposure'].includes(value)

export function parseConditions(raw: unknown): Conditions | undefined {
  if (!isGrowthObject(raw)) return
  const conditions: Conditions = { countries: [], languages: [], appVersions: [] }
  for (const field of ['countries', 'languages', 'appVersions'] as const) {
    const entries = raw[field]
    if (!Array.isArray(entries) || entries.length > 10 || entries.some(entry =>
      typeof entry !== 'string' || !entry || entry.length > 64 || entry.trim() !== entry || /[\x00-\x1f\x7f]/.test(entry))) return
    const values = (entries as string[]).map(entry => field === 'countries' ? entry.toUpperCase() : field === 'languages' ? entry.toLowerCase() : entry)
    if (new Set(values).size !== values.length
      || field === 'countries' && values.some(entry => !/^[A-Z]{2}$/.test(entry))
      || field === 'languages' && values.some(entry => !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(entry))) return
    conditions[field] = values
  }
  return conditions
}

function parseTarget(row: Record<string, unknown>): GrowthTarget | undefined {
  const { key, enabled, rollout, salt } = row
  const conditions = parseConditions(row.conditions)
  if (isGrowthKey(key) && typeof enabled === 'boolean' && integer(rollout, 0, 100)
    && typeof salt === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(salt) && conditions) return { key, enabled, rollout, salt, conditions }
}

function messageOf(row: Record<string, unknown>, target: GrowthTarget): GrowthMessage | undefined {
  const { name, trigger, goal, kind, title, body, actionLabel, href, priority, perSession, maxLifetime, cooldownHours,
    windowHours, audience, startsAt, endsAt } = row
  if (!text(name, 80) || !name.trim() || !isEvent(trigger) || !isEvent(goal) || (kind !== 'banner' && kind !== 'dialog')
    || !text(title, 100) || !title.trim() || !text(body, 500) || !text(actionLabel, 40)
    || typeof href !== 'string' || href.length > 500 || !/^\/(?!\/)/.test(href) || /[\\\x00-\x20\x7f]|%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(href)
    || !integer(priority, 0, 100) || !integer(perSession, 1, 5) || !integer(maxLifetime, perSession, 20)
    || !integer(cooldownHours, 1, 168) || !integer(windowHours, 1, 168)
    || audience !== undefined && audience !== 'viewed_item_without_cart'
    || startsAt !== undefined && !growthTimestamp(startsAt) || endsAt !== undefined && !growthTimestamp(endsAt)
    || startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) return
  return {
    ...target, name, trigger, goal, kind, title, body, actionLabel, href, priority, perSession, maxLifetime, cooldownHours, windowHours,
    ...(audience ? { audience } : {}), ...(startsAt ? { startsAt } : {}), ...(endsAt ? { endsAt } : {}),
  }
}

export function parseGrowthSpec(kind: GrowthKind, raw: unknown): GrowthSpec | undefined {
  if (!isGrowthObject(raw)) return
  const rows = kind === 'config' ? raw.flags : raw.messages
  if (!Array.isArray(rows) || rows.length > (kind === 'config' ? 100 : 50)) return
  const flags: GrowthFlag[] = []
  const messages: GrowthMessage[] = []
  const keys = new Set<string>()
  for (const row of rows) {
    if (!isGrowthObject(row)) return
    const target = parseTarget(row)
    if (!target || keys.has(target.key)) return
    keys.add(target.key)
    if (kind === 'config') {
      const { value } = row
      if (typeof value !== 'boolean'
        && !(typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e12)
        && !(typeof value === 'string' && value.length <= 1000 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value))) return
      flags.push({ ...target, value })
    } else {
      const message = messageOf(row, target)
      if (!message) return
      messages.push(message)
    }
  }
  const spec = kind === 'config' ? { flags } : { messages }
  if (new TextEncoder().encode(JSON.stringify(spec)).length <= (kind === 'config' ? 249_000 : 119_000)) return spec
}
