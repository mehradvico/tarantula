import { growthDocuments } from '../../utils/growthSnapshots'
import { publicProject } from '../../utils/projectIdentity'

export default defineEventHandler(async event => {
  const project = await publicProject(event)
  const { active } = growthDocuments(event)
  const snapshot = active()?.value
  if (snapshot?.projectId !== project.id) throw createError({ statusCode: 404, statusMessage: 'growth_snapshot_unavailable' })
  return snapshot
})
