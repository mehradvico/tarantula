import { parseGrowthSpec, growthTimestamp, type GrowthSnapshot } from '../../../../app/utils/growthSnapshots'
import { readAdminBody } from '../../../utils/adminSession'
import { growthDocuments } from '../../../utils/growthSnapshots'
import { projectIdentity } from '../../../utils/projectIdentity'
import { revisionOf, workspace, workspaceAction } from '../../../utils/workspace'

export default defineEventHandler(async event => {
  workspaceAction(event)
  const request = await readAdminBody(event, 251_000)
  const revision = revisionOf(request.revision)
  const { kind, store, draft, active } = growthDocuments(event)

  if (request.action === 'save') {
    const spec = parseGrowthSpec(kind, request.spec)
    if (!spec) throw createError({ statusCode: 400, statusMessage: 'invalid_growth_spec' })
    return store.save(`${kind}:draft`, revision, spec)
  }
  if (request.action !== 'publish' && request.action !== 'import') throw createError({ statusCode: 400, statusMessage: 'invalid_growth_action' })
  const project = await projectIdentity(event)
  if (!project.writeKeyMatches) throw createError({ statusCode: 503, statusMessage: 'project_keys_mismatch' })
  const history = workspace(event, 'growth-versions')

  return store.transaction(() => {
    const current = active()
    const next = draft()
    if ((next?.revision ?? 0) !== revision || current && current.value.projectId !== project.id) {
      throw createError({ statusCode: 409, statusMessage: 'workspace_revision_conflict' })
    }
    let snapshot: GrowthSnapshot
    if (request.action === 'import') {
      if (current) throw createError({ statusCode: 409, statusMessage: 'growth_publication_exists' })
      const { projectId, version, publishedAt, schemaVersion } = request
      const spec = parseGrowthSpec(kind, request)
      if (!spec || projectId !== project.id || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1
        || !growthTimestamp(publishedAt) || Date.parse(publishedAt) > Date.now()
        || (schemaVersion !== 1 && (kind !== 'messages' || schemaVersion !== 2))
        || (schemaVersion === 1 && 'messages' in spec && spec.messages.some(row => row.audience))) {
        throw createError({ statusCode: 400, statusMessage: 'invalid_growth_import' })
      }
      snapshot = { ...spec, projectId, version, publishedAt, schemaVersion }
      store.save(`${kind}:draft`, revision, spec)
    } else {
      if (!next || request.confirm !== 'publish') throw createError({ statusCode: 409, statusMessage: 'growth_publish_invalid' })
      const spec = next.value
      const same = current && JSON.stringify(spec) === JSON.stringify('flags' in current.value ? { flags: current.value.flags } : { messages: current.value.messages })
      if (same) return current.value
      const version = (current?.value.version ?? 0) + 1
      if (!Number.isSafeInteger(version)) throw createError({ statusCode: 409, statusMessage: 'growth_version_limit' })
      snapshot = { ...spec, schemaVersion: kind === 'messages' ? 2 : 1, projectId: project.id, version, publishedAt: new Date().toISOString() }
    }
    history.save(`${kind}:${snapshot.version}`, 0, snapshot)
    store.save(`${kind}:active`, current?.revision ?? 0, snapshot)
    return snapshot
  })
})
