import { randomUUID } from 'node:crypto'
import { isGoalEvent, type Goal } from '../../../../app/utils/activity'
import { readAdminBody } from '../../../utils/adminSession'
import { revisionOf, workspace, workspaceAction } from '../../../utils/workspace'

export default defineEventHandler(async event => {
  workspaceAction(event)
  const { action, name, event: goal, id, revision } = await readAdminBody(event)
  const version = revisionOf(revision)
  const create = id === undefined && version === 0
  const edit = typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id) && version > 0
  const store = workspace(event, 'goals')
  if (action === 'remove' && edit) {
    store.remove(id, version)
    return { removed: true }
  }
  if (action !== 'save' || (!create && !edit) || typeof name !== 'string' || !name.trim()
    || name.length > 80 || !isGoalEvent(goal)) throw createError({ statusCode: 400, statusMessage: 'invalid_goal' })
  return store.transaction(() => {
    const saved = store.list<Goal>()
    if (create && saved.length >= 100) throw createError({ statusCode: 422, statusMessage: 'goal_limit' })
    if (saved.some(row => row.id !== id && row.value.event === goal)) throw createError({ statusCode: 409, statusMessage: 'goal_event_exists' })
    return store.save(edit ? id : randomUUID(), version, { name: name.trim(), event: goal })
  })
})
