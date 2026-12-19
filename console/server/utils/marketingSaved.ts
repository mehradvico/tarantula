import { randomUUID } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import type { H3Event } from 'h3'
import { readBiDefinitions, updateBiOwnerDefinitions } from './biDefinitions.ts'
import { biPrincipal, requireBiRole } from './biAccess.ts'
import { parseSavedMarketingSpec, savedMarketingBoards, savedMarketingLabels, savedMarketingName, validateSavedMarketingState, type SavedMarketingReport, type SavedMarketingState } from '../../shared/marketing/saved.ts'
const invalid = () => createError({ statusCode: 400, statusMessage: 'marketing_invalid_saved' })
const conflict = () => createError({ statusCode: 409, statusMessage: 'marketing_saved_conflict' })
function location(event: H3Event) { const config = useRuntimeConfig(event); return { file: resolve(dirname(String(config.reportsFile)), 'marketing-reports.json'), project: String(config.projectId) } }
function stateFromRows(rows: unknown[]): SavedMarketingState { if (!rows.length) return { version: 0, reports: [] }; if (rows.length !== 1) throw Error('marketing_invalid_saved'); return validateSavedMarketingState(rows[0]) }
export async function readMarketingSavedRaw(event: H3Event): Promise<SavedMarketingState> {
  const { file, project } = location(event)
  try { return stateFromRows(await readBiDefinitions<unknown>(event, file, project)) }
  catch { throw createError({ statusCode: 503, statusMessage: 'marketing_saved_unavailable' }) }
}
export async function readMarketingSaved(event: H3Event) { const user = await biPrincipal(event); requireBiRole(user, 'owner'); const state = await readMarketingSavedRaw(event); const fresh = await biPrincipal(event); requireBiRole(fresh, 'owner'); if (fresh.scope !== user.scope) throw createError({ statusCode: 403, statusMessage: 'bi_access_denied' }); return state }
export async function changeMarketingSaved(event: H3Event, body: Record<string, unknown>) {
  requireBiRole(await biPrincipal(event), 'owner')
  if (Object.keys(body).some(key => !['expectedVersion', 'action', 'id', 'expectedReportVersion', 'name', 'spec'].includes(key)) || !Number.isSafeInteger(body.expectedVersion) || Number(body.expectedVersion) < 0 || !['save', 'remove', 'save_defaults'].includes(String(body.action))) throw invalid()
  let spec: ReturnType<typeof parseSavedMarketingSpec> | undefined, name: string | undefined
  try { if (body.action !== 'remove') spec = parseSavedMarketingSpec(body.spec); if (body.action === 'save') name = savedMarketingName(body.name) } catch { throw invalid() }
  const { file, project } = location(event)
  return updateBiOwnerDefinitions<unknown, SavedMarketingState>(event, file, project, async input => {
    let state: SavedMarketingState
    try { state = stateFromRows(input) } catch { throw createError({ statusCode: 503, statusMessage: 'marketing_saved_unavailable' }) }
    if (state.version !== body.expectedVersion) throw conflict()
    const owner = (await biPrincipal(event)).uid, now = new Date().toISOString(), version = state.version + 1
    function create(id: string, title: string, definition: NonNullable<typeof spec>): SavedMarketingReport { return { type: 'marketing', id, name: title, spec: definition, version, createdAt: now, updatedAt: now, ownerUid: owner, history: [] } }
    if (body.action === 'save_defaults') {
      for (const board of savedMarketingBoards) {
        const id = `marketing_default_${board}`
        if (!state.reports.some(row => row.id === id)) state.reports.push(create(id, `مارکتینگ · ${savedMarketingLabels[board]}`, { ...spec!, board }))
      }
    } else {
      if (body.id !== undefined && (typeof body.id !== 'string' || !/^marketing_[A-Za-z0-9_-]{1,65}$/.test(body.id))) throw invalid()
      const old = state.reports.find(row => row.id === body.id)
      if (body.id && !old) throw createError({ statusCode: 404, statusMessage: 'marketing_saved_missing' })
      if (old && body.expectedReportVersion !== old.version || !old && body.expectedReportVersion !== undefined && body.expectedReportVersion !== 0) throw conflict()
      if (body.action === 'remove') { if (!old) throw invalid(); state.reports = state.reports.filter(row => row.id !== old.id) }
      else if (old) {
        const { name: previousName, version: previousVersion, updatedAt, spec: previousSpec } = old
        const next = { ...old, name: name!, spec: spec!, version, updatedAt: now, history: [...old.history, { name: previousName, version: previousVersion, updatedAt, spec: previousSpec }].slice(-10) }
        state.reports = state.reports.map(row => row.id === old.id ? next : row)
      } else state.reports.push(create(`marketing_${randomUUID()}`, name!, spec!))
    }
    state.version = version
    try { state = validateSavedMarketingState(state) } catch { throw createError({ statusCode: 409, statusMessage: 'marketing_saved_name_or_limit' }) }
    return { rows: [state], result: state }
  })
}
