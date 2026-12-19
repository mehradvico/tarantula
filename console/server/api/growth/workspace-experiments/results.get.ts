import type { ExperimentResults, ExperimentVersion } from '../../../../app/utils/experiments'
import { projectIdentity } from '../../../utils/projectIdentity'
import { requireAnalyticsJson } from '../../../utils/requireAnalyticsJson'
import { workspace } from '../../../utils/workspace'

export default defineEventHandler(async event => {
  const { version, key } = getQuery(event)
  if (typeof version !== 'string' || !/^\d{1,16}$/.test(version) || typeof key !== 'string' || key.length > 64) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_experiment' })
  }
  const snapshot = workspace(event, 'experiment-versions').get<ExperimentVersion>(version)?.value
  const experiment = snapshot?.experiments.find(item => item.key === key)
  if (!snapshot || !experiment) throw createError({ statusCode: 404, statusMessage: 'unknown_experiment' })
  const { id } = await projectIdentity(event)
  if (snapshot.projectId !== id) throw createError({ statusCode: 409, statusMessage: 'experiment_project_mismatch' })
  const { apiBase, readKey } = useRuntimeConfig(event)
  try {
    const response = await $fetch.raw<ExperimentResults>(`${String(apiBase).replace(/\/+$/, '')}/v1/growth/experiments/results`, {
      query: {
        version, key, goal: experiment.goal, variants: experiment.variants.map(item => item.key).join(','),
        publishedAt: snapshot.publishedAt, endsAt: experiment.endsAt, windowHours: experiment.windowHours ?? 24,
      },
      headers: { 'X-Tarantula-Read-Key': String(readKey) }, retry: 0, redirect: 'error', timeout: 31_000,
    })
    return { ...requireAnalyticsJson(response), goal: experiment.goal, windowHours: experiment.windowHours ?? 24, minimumSubjects: experiment.minimumSubjects ?? 100 }
  } catch (failure) {
    const error = failure as { statusCode?: number; data?: { error?: string } }
    throw createError({ statusCode: error.statusCode ?? 502, statusMessage: error.data?.error ?? 'experiment_results_unavailable' })
  }
})
