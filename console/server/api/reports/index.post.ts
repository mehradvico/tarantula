import { randomUUID } from 'node:crypto'
import { isAnalysis } from '../../../app/utils/savedQuestions'
import { readAdminBody } from '../../utils/adminSession'
import { revisionOf, workspace, workspaceAction } from '../../utils/workspace'

export default defineEventHandler(async event => {
  workspaceAction(event)
  const { id, revision, name, analysis, pinned, action } = await readAdminBody(event, 16_384)
  const version = revisionOf(revision)
  if (id !== undefined && (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_report_id' })
  }
  const store = workspace(event, 'reports')
  if (action === 'remove' && id && version > 0) {
    store.remove(id, version)
    return { removed: true }
  }
  if (action !== 'save' || (id === undefined) !== (version === 0) || typeof name !== 'string' || !name.trim()
    || name.length > 80 || typeof pinned !== 'boolean' || !isAnalysis(analysis) || analysis.filters.length > 12
    || analysis.filters.some(filter => filter.value.length > 128)) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_report' })
  }
  return store.transaction(() => {
    if (!id && store.list(100).length >= 100) throw createError({ statusCode: 422, statusMessage: 'report_limit' })
    return store.save(id ?? randomUUID(), version, {
      name: name.trim(), pinned,
      analysis: {
        source: analysis.source, view: analysis.view, group: analysis.group, metric: analysis.metric,
        filters: analysis.filters.map(({ field, value }) => ({ field, value })),
      },
    })
  })
})
