import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { H3Event } from 'h3'

export interface GoalDefinition {
  id: string
  name: string
  eventName: string
  createdAt: string
}

type GoalFile = Record<string, GoalDefinition[]>
let writeQueue: Promise<void> = Promise.resolve()

function location(event: H3Event) {
  const config = useRuntimeConfig(event)
  return { file: resolve(String(config.goalsFile)), project: String(config.projectId) }
}

async function read(file: string): Promise<GoalFile> {
  try {
    const data = JSON.parse(await readFile(file, 'utf8')) as GoalFile
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid goals file')
    return data
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw error
  }
}

async function write(file: string, data: GoalFile) {
  await mkdir(dirname(file), { recursive: true })
  const temporary = `${file}.${randomUUID()}.tmp`
  await writeFile(temporary, JSON.stringify(data), { encoding: 'utf8', mode: 0o600 })
  await rename(temporary, file)
}

function serialized<T>(action: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(action)
  writeQueue = result.then(() => undefined, () => undefined)
  return result
}

export async function listGoals(event: H3Event): Promise<GoalDefinition[]> {
  const { file, project } = location(event)
  return (await read(file))[project] ?? []
}

export function createGoal(event: H3Event, name: string, eventName: string): Promise<GoalDefinition> {
  return serialized(async () => {
    const { file, project } = location(event)
    const data = await read(file)
    const goals = data[project] ?? []
    if (goals.length >= 30) throw createError({ statusCode: 409, statusMessage: 'goal_limit_reached' })
    if (goals.some(goal => goal.eventName === eventName)) throw createError({ statusCode: 409, statusMessage: 'goal_already_exists' })
    const goal = { id: randomUUID(), name, eventName, createdAt: new Date().toISOString() }
    data[project] = [...goals, goal]
    await write(file, data)
    return goal
  })
}

export function deleteGoal(event: H3Event, id: string): Promise<void> {
  return serialized(async () => {
    const { file, project } = location(event)
    const data = await read(file)
    const goals = data[project] ?? []
    if (!goals.some(goal => goal.id === id)) throw createError({ statusCode: 404, statusMessage: 'goal_not_found' })
    data[project] = goals.filter(goal => goal.id !== id)
    await write(file, data)
  })
}
