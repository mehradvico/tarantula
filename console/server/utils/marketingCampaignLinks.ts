import { randomUUID } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import type { H3Event } from 'h3'
import { readBiDefinitions, updateBiOwnerDefinitions } from './biDefinitions.ts'
import { marketingScope, assertMarketingScope } from './marketingReport.ts'
import { biPrincipal } from './biAccess.ts'
import { campaignDate, campaignTuple, parseCampaignLink, validateCampaignLinkState, type CampaignLinkState, type CampaignLinkSessions } from '../../shared/marketing/campaignLinks.ts'

function location(event: H3Event) { const config = useRuntimeConfig(event); return { file: resolve(dirname(String(config.reportsFile)), 'marketing-campaign-links.json'), project: String(config.projectId) } }
function parseRows(rows: unknown[]): CampaignLinkState { if (!rows.length) return { version: 0, links: [] }; if (rows.length !== 1) throw Error('invalid'); return validateCampaignLinkState(rows[0]) }
export async function readCampaignLinks(event: H3Event): Promise<CampaignLinkState> {
  const scope = await marketingScope(event), { file, project } = location(event)
  let result: CampaignLinkState
  try { result = parseRows(await readBiDefinitions<unknown>(event,file,project)) }
  catch { throw createError({ statusCode: 503, statusMessage: 'campaign_library_unavailable' }) }
  await assertMarketingScope(event,scope)
  return result
}
export async function changeCampaignLinks(event: H3Event, body: Record<string,unknown>) {
  const scope = await marketingScope(event)
  const invalid = () => createError({ statusCode: 400, statusMessage: 'campaign_invalid' })
  if (Object.keys(body).some(key => !['action','expectedVersion','input','id'].includes(key)) || !Number.isSafeInteger(body.expectedVersion) || Number(body.expectedVersion) < 0 || !['create','remove'].includes(String(body.action))) throw invalid()
  let input: ReturnType<typeof parseCampaignLink> | undefined
  try { if (body.action === 'create') { if (body.id !== undefined) throw Error(); input = parseCampaignLink(body.input) } else if (typeof body.id !== 'string' || body.input !== undefined) throw Error() } catch { throw invalid() }
  const { file, project } = location(event)
  return updateBiOwnerDefinitions<unknown, CampaignLinkState>(event,file,project,async rows => {
    await assertMarketingScope(event,scope)
    let state: CampaignLinkState
    try { state = parseRows(rows) } catch { throw createError({ statusCode: 503, statusMessage: 'campaign_library_unavailable' }) }
    if (state.version !== body.expectedVersion) throw createError({ statusCode: 409, statusMessage: 'campaign_version_conflict' })
    if (body.action === 'create') {
      if (state.links.length >= 200) throw createError({ statusCode: 409, statusMessage: 'campaign_library_limit' })
      if (state.links.some(row => campaignTuple(row) === campaignTuple(input!))) throw createError({ statusCode: 409, statusMessage: 'campaign_duplicate' })
      state.links.push({ ...input!, id: `link_${randomUUID()}`, createdAt: new Date().toISOString(), ownerUid: (await biPrincipal(event)).uid })
    } else {
      if (!state.links.some(row => row.id === body.id)) throw createError({ statusCode: 404, statusMessage: 'campaign_missing' })
      state.links = state.links.filter(row => row.id !== body.id)
    }
    state.version++
    state = validateCampaignLinkState(state)
    await assertMarketingScope(event,scope)
    return { rows: [state], result: state }
  })
}
export async function readCampaignLinkSessions(event: H3Event, query: Record<string,unknown>): Promise<CampaignLinkSessions> {
  const scope = await marketingScope(event)
  let from: string, to: string
  try { from = campaignDate(query.from); to = campaignDate(query.to); if (Object.keys(query).some(key => !['from','to'].includes(key)) || to < from || Date.parse(to)-Date.parse(from) > 335*86400000) throw Error() }
  catch { throw createError({ statusCode: 400, statusMessage: 'campaign_invalid_period' }) }
  const state = await readCampaignLinks(event), config = useRuntimeConfig(event)
  const controller = new AbortController(), response = event.node?.res
  const abort = () => controller.abort(), timer = setTimeout(abort,45000)
  response?.once('close',abort)
  let raw: unknown
  try { raw = await $fetch(`${String(config.apiBase).replace(/\/$/,'')}/v1/analytics/marketing/campaign-links`, { query: { from,to }, headers: { 'X-Tarantula-Read-Key': String(config.readKey) }, signal: controller.signal, timeout: 45000 }) }
  catch { await assertMarketingScope(event,scope); throw createError({ statusCode: 503, statusMessage: 'campaign_sessions_unavailable' }) }
  finally { clearTimeout(timer); response?.removeListener('close',abort); controller.abort() }
  let result: CampaignLinkSessions
  try {
    const data = raw as { from: string; to: string; generatedAt: string; truncated: boolean; links: Record<string,unknown>[] }
    if (!data || data.from !== from || data.to !== to || typeof data.truncated !== 'boolean' || typeof data.generatedAt !== 'string' || !Number.isFinite(Date.parse(data.generatedAt)) || !Array.isArray(data.links) || data.links.length > 100000) throw Error()
    const counts = new Map<string,number>()
    for (const row of data.links) {
      if (!row || ['campaignId','source','medium','campaign','content'].some(key => typeof row[key] !== 'string' || String(row[key]).length > 160) || !Number.isSafeInteger(row.sessions) || Number(row.sessions) < 0) throw Error()
      const tuple = campaignTuple(row as unknown as Parameters<typeof campaignTuple>[0])
      if (counts.has(tuple)) throw Error()
      counts.set(tuple,Number(row.sessions))
    }
    result = { from,to,generatedAt: data.generatedAt,truncated: data.truncated,links: state.links.map(row => ({ id: row.id, sessions: data.truncated ? null : counts.get(campaignTuple(row)) ?? 0 })) }
  } catch { throw createError({ statusCode: 502, statusMessage: 'campaign_sessions_invalid_response' }) }
  await assertMarketingScope(event,scope)
  return result
}
