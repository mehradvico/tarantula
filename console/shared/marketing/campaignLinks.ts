import { marketingDate, safeMarketingString } from './validation.ts'

export interface CampaignLinkInput {
  destination: string; source: string; medium: string; campaign: string; campaignId: string; content: string
  owner: string; campaignDate: string
}
export interface CampaignLink extends CampaignLinkInput { id: string; createdAt: string; ownerUid: number }
export interface CampaignLinkState { version: number; links: CampaignLink[] }
export interface CampaignLinkSessions {
  from: string; to: string; generatedAt: string; truncated: boolean
  links: { id: string; sessions: number | null }[]
}
export function campaignToken(value: unknown): string {
  const text = safeMarketingString(value, 80)
  if (!/^[a-z0-9]+(?:[_-][a-z0-9]+)*$/.test(text) || /[\d۰-۹٠-٩]{6,}/u.test(text) || /(?:\d[ ()+./-]*){10,}/.test(text)) throw Error('campaign_token_invalid')
  return text
}
export function campaignDate(value: unknown): string {
  const date = marketingDate(value)
  if (date <= '0001-01-01' || date >= '9999-12-31') throw Error('campaign_date_invalid')
  return date
}
export function campaignDestination(value: unknown): string {
  if (typeof value !== 'string' || value.length > 1800 || /[\s<>\x00-\x1f\x7f]/.test(value)) throw Error('campaign_destination_invalid')
  const url = new URL(value)
  // Keep personal data, authorization tokens and fragment state out of shared URLs.
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.port || !url.hostname.includes('.') || /^localhost$|\.local$|\.internal$|^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) throw Error('campaign_destination_invalid')
  const path = decodeURIComponent(url.pathname)
  safeMarketingString(path, 1800, true)
  if (/(?:^|\/)(?:token|secret|password|reset|verify|auth|account|users?|checkout)(?:\/|$)/i.test(path) || /(?:^|\/)[a-f0-9]{24,}(?:\/|$)/i.test(path)) throw Error('campaign_destination_invalid')
  // Public listing filters only. Free text (q/search), identity and authorization
  // parameters are deliberately absent. Existing attribution is always replaced.
  const seen = new Set<string>()
  for (const [key, rawValue] of [...url.searchParams]) {
    if (/^utm_/i.test(key)) { url.searchParams.delete(key); continue }
    const text = safeMarketingString(rawValue, 100)
    if (seen.has(key)) throw Error('campaign_destination_invalid')
    seen.add(key)
    const valid = key === 'category' ? /^[\p{L}\p{N}]+(?:[_-][\p{L}\p{N}]+)*$/u.test(text) && text.length <= 60
      : ['categoryId','productId','vendorId'].includes(key) ? /^(?:[1-9]\d{0,9}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(text)
      : ['categoryIds','brandIds'].includes(key) ? /^[1-9]\d{0,9}(?:,[1-9]\d{0,9}){0,4}$/.test(text)
      : key === 'page' ? /^[1-9]\d{0,3}$/.test(text)
      : key === 'sort' ? /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/i.test(text) && text.length <= 40
      : ['priceFrom','priceTo'].includes(key) ? /^(?:0|[1-9]\d{0,11})$/.test(text)
      : false
    if (!valid) throw Error('campaign_destination_invalid')
  }
  return url.href
}
export function parseCampaignLink(raw: unknown): CampaignLinkInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('campaign_invalid')
  const row = raw as Record<string, unknown>
  if (Object.keys(row).some(key => !['destination','source','medium','campaign','campaignId','content','owner','campaignDate'].includes(key))) throw Error('campaign_invalid')
  return { destination: campaignDestination(row.destination), source: campaignToken(row.source), medium: campaignToken(row.medium), campaign: campaignToken(row.campaign), campaignId: campaignToken(row.campaignId), content: campaignToken(row.content), owner: campaignToken(row.owner), campaignDate: campaignDate(row.campaignDate) }
}
export function campaignLinkUrl(raw: CampaignLinkInput): string {
  const input = parseCampaignLink(raw), url = new URL(input.destination)
  for (const [key,value] of Object.entries({ utm_source: input.source, utm_medium: input.medium, utm_campaign: input.campaign, utm_id: input.campaignId, utm_content: input.content })) url.searchParams.set(key,value)
  return url.href
}
export function campaignLinkName(row: Pick<CampaignLinkInput,'owner'|'campaignDate'|'campaign'|'source'|'medium'|'content'>): string {
  return `${row.campaignDate}_${row.owner}_${row.campaign}_${row.source}_${row.medium}_${row.content}`
}
export function campaignTuple(row: Pick<CampaignLinkInput,'campaignId'|'source'|'medium'|'campaign'|'content'>): string {
  return JSON.stringify([row.campaignId,row.source,row.medium,row.campaign,row.content])
}
export function validateCampaignLinkState(raw: unknown): CampaignLinkState {
  const state = raw as CampaignLinkState
  if (!state || !Number.isSafeInteger(state.version) || state.version < 0 || !Array.isArray(state.links) || state.links.length > 200 || Object.keys(state).some(key => !['version','links'].includes(key))) throw Error('campaign_state_invalid')
  const ids = new Set<string>(), tuples = new Set<string>()
  const links = state.links.map(row => {
    if (!row || typeof row.id !== 'string' || !/^link_[a-f0-9-]{36}$/.test(row.id) || ids.has(row.id) || !Number.isSafeInteger(row.ownerUid) || row.ownerUid < 0 || typeof row.createdAt !== 'string' || !Number.isFinite(Date.parse(row.createdAt))) throw Error('campaign_state_invalid')
    const {id,createdAt,ownerUid,...input} = row, parsed = parseCampaignLink(input), tuple = campaignTuple(parsed)
    if (tuples.has(tuple)) throw Error('campaign_duplicate')
    ids.add(id); tuples.add(tuple)
    return { ...parsed, id, createdAt, ownerUid }
  })
  return { version: state.version, links }
}
