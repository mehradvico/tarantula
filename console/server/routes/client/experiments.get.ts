import type { ExperimentVersion } from '../../../app/utils/experiments'
import { publicProject } from '../../utils/projectIdentity'
import { workspace } from '../../utils/workspace'

export default defineEventHandler(async event => {
  const project = await publicProject(event)
  const snapshot = workspace(event, 'experiments').get<ExperimentVersion>('active')?.value
  if (snapshot?.projectId !== project.id) throw createError({ statusCode: 404, statusMessage: 'experiment_snapshot_unavailable' })
  return snapshot
})
