import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import type { H3Event } from 'h3'
import { readDefinitions, updateDefinitions } from './projectDefinitions'

export interface AudienceDefinition { id: string; name: string; events: string[]; days: number; match: 'all' | 'any'; minimum: number; createdAt: string }
function location(event: H3Event) {
  const config = useRuntimeConfig(event)
  return { file: resolve(String(config.audiencesFile)), project: String(config.projectId) }
}
export function listAudiences(event: H3Event) {
  const { file, project } = location(event)
  return readDefinitions<AudienceDefinition>(file, project)
}
export function saveAudience(event: H3Event, input: Omit<AudienceDefinition, 'id' | 'createdAt'>) {
  const { file, project } = location(event)
  return updateDefinitions<AudienceDefinition, AudienceDefinition>(file, project, rows => {
    if (rows.length >= 50) throw createError({ statusCode: 409, statusMessage: 'audience_limit_reached' })
    if (rows.some(row => row.name === input.name)) throw createError({ statusCode: 409, statusMessage: 'audience_already_exists' })
    const definition = { ...input, id: randomUUID(), createdAt: new Date().toISOString() }
    return { rows: [...rows, definition], result: definition }
  })
}
export function removeAudience(event: H3Event, id: string) {
  const { file, project } = location(event)
  return updateDefinitions<AudienceDefinition, void>(file, project, rows => {
    if (!rows.some(row => row.id === id)) throw createError({ statusCode: 404, statusMessage: 'audience_not_found' })
    return { rows: rows.filter(row => row.id !== id), result: undefined }
  })
}
