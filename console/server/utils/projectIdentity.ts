import type { H3Event } from 'h3'
import { requireAnalyticsJson } from './requireAnalyticsJson'

interface Project { id: string; name: string; allowedOrigins: string[]; writeKeyMatches: boolean }
let cached: { until: number; project: Project } | undefined
let pending: Promise<Project> | undefined

export async function projectIdentity(event: H3Event) {
  const { apiBase, readKey, public: settings } = useRuntimeConfig(event)
  try {
    const report = await $fetch.raw<Project>(
      `${String(apiBase).replace(/\/+$/, '')}/v1/project`, {
        headers: { 'X-Tarantula-Read-Key': String(readKey), 'X-Tarantula-Write-Key': String(settings.writeKey) },
        timeout: 5000, redirect: 'error', retry: 0,
      },
    )
    const project = requireAnalyticsJson(report)
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(project.id) || !Array.isArray(project.allowedOrigins)
      || typeof project.writeKeyMatches !== 'boolean') throw new Error('Invalid project response')
    return project
  } catch (failure) {
    const error = failure as { statusCode?: number; statusMessage?: string; data?: { error?: string } }
    throw createError({ statusCode: error.statusCode ?? 502, statusMessage: error.data?.error ?? error.statusMessage ?? 'api_unreachable' })
  }
}

function clientProject(event: H3Event) {
  if (cached && cached.until > Date.now()) return Promise.resolve(cached.project)
  pending ??= projectIdentity(event).then(project => {
    cached = { project, until: Date.now() + 30_000 }
    return project
  }).finally(() => { pending = undefined })
  return pending
}

export async function publicProject(event: H3Event) {
  setHeader(event, 'Cache-Control', 'no-store')
  setHeader(event, 'Vary', 'Origin')
  if (getQuery(event).k !== useRuntimeConfig(event).public.writeKey) {
    throw createError({ statusCode: 401, statusMessage: 'unknown_write_key' })
  }
  const project = await clientProject(event)
  if (!project.writeKeyMatches) throw createError({ statusCode: 503, statusMessage: 'project_keys_mismatch' })
  const origin = getRequestHeader(event, 'origin')
  if (origin && !project.allowedOrigins.includes(origin)) throw createError({ statusCode: 403, statusMessage: 'origin_not_allowed' })
  if (origin) setHeader(event, 'Access-Control-Allow-Origin', origin)
  return project
}
