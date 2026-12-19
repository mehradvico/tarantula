import { parseExperiments, type Experiment, type ExperimentVersion } from '../../../../app/utils/experiments'
import { readAdminBody } from '../../../utils/adminSession'
import { projectIdentity } from '../../../utils/projectIdentity'
import { revisionOf, workspace, workspaceAction } from '../../../utils/workspace'

export default defineEventHandler(async event => {
  workspaceAction(event)
  const body = await readAdminBody(event, 61_000)
  const revision = revisionOf(body.revision)
  const store = workspace(event, 'experiments')
  if (body.action === 'save') {
    const experiments = parseExperiments(body.experiments)
    if (!experiments) throw createError({ statusCode: 400, statusMessage: 'invalid_experiments' })
    return { revision: store.save('draft', revision, experiments).revision }
  }
  if (body.action !== 'publish' && body.action !== 'import') throw createError({ statusCode: 400, statusMessage: 'invalid_experiment_action' })
  const project = await projectIdentity(event)
  if (!project.writeKeyMatches) throw createError({ statusCode: 503, statusMessage: 'project_keys_mismatch' })
  const versions = workspace(event, 'experiment-versions')

  return store.transaction(() => {
    const draft = store.get<Experiment[]>('draft')
    const active = store.get<ExperimentVersion>('active')
    if ((draft?.revision ?? 0) !== revision) throw createError({ statusCode: 409, statusMessage: 'workspace_revision_conflict' })
    if (body.action === 'import') {
      const { projectId, version, publishedAt, schemaVersion } = body
      const experiments = parseExperiments(body.experiments)
      if (active) throw createError({ statusCode: 409, statusMessage: 'experiment_publication_exists' })
      if (projectId !== project.id || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 1
        || typeof publishedAt !== 'string' || !Number.isFinite(Date.parse(publishedAt)) || Date.parse(publishedAt) > Date.now()
        || schemaVersion !== 1 || !experiments) throw createError({ statusCode: 400, statusMessage: 'invalid_experiment_import' })
      const snapshot: ExperimentVersion = { schemaVersion: 1, projectId, version, publishedAt: new Date(publishedAt).toISOString(), experiments }
      versions.save(String(version), 0, snapshot)
      store.save('active', 0, snapshot)
      store.save('draft', revision, experiments)
      return snapshot
    }
    if (!draft || body.confirm !== 'publish' || active && active.value.projectId !== project.id) {
      throw createError({ statusCode: 409, statusMessage: 'experiment_publish_invalid' })
    }
    if (active && JSON.stringify(active.value.experiments) === JSON.stringify(draft.value)) return active.value
    const version = (active?.value.version ?? 0) + 1
    if (!Number.isSafeInteger(version)) throw createError({ statusCode: 409, statusMessage: 'experiment_version_limit' })
    const snapshot: ExperimentVersion = {
      schemaVersion: 1, projectId: project.id, version, publishedAt: new Date().toISOString(), experiments: draft.value,
    }
    versions.save(String(version), 0, snapshot)
    store.save('active', active?.revision ?? 0, snapshot)
    return snapshot
  })
})
