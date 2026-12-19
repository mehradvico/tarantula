import { growthTimestamp, isGrowthKey, isGrowthObject, parseConditions, type Conditions } from './growthSnapshots'

export interface Experiment {
  key: string
  name: string
  enabled: boolean
  salt: string
  goal: string
  conditions: Conditions
  variants: { key: string; weight: number }[]
  endsAt?: string
  windowHours?: number
  minimumSubjects?: number
}

export interface ExperimentVersion {
  schemaVersion: 1
  projectId: string
  version: number
  publishedAt: string
  experiments: Experiment[]
}

export interface ExperimentState {
  revision: number
  draft: Experiment[]
  active?: ExperimentVersion
  versions: { version: number; publishedAt: string; experiments: Pick<Experiment, 'key' | 'name'>[] }[]
}

export interface ExperimentResults {
  from: string
  until: string
  conflicts: number
  variants: { key: string; exposed: number; eligible: number; conversions: number }[]
}

const ignoredGoals = new Set(['$heartbeat', '$page_engagement', 'experiment_exposure', 'in_app_impression', 'in_app_click', 'in_app_dismiss'])
const integer = (raw: unknown, min: number, max: number): raw is number =>
  typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= min && raw <= max

export function parseExperiments(raw: unknown): Experiment[] | undefined {
  if (!Array.isArray(raw) || raw.length > 20) return
  const experiments: Experiment[] = []
  for (const item of raw) {
    if (!isGrowthObject(item)) return
    const { key, name, salt, enabled, goal, variants, conditions, endsAt, windowHours, minimumSubjects } = item
    const cleanConditions = parseConditions(conditions)
    if (!isGrowthKey(key) || experiments.some(experiment => experiment.key === key)
      || typeof name !== 'string' || !name.trim() || name.length > 80 || /[<>\x00-\x1f\x7f]/.test(name)
      || typeof salt !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(salt) || typeof enabled !== 'boolean'
      || typeof goal !== 'string' || goal.length > 64 || !/^\$?[A-Za-z][A-Za-z0-9_.:-]*$/.test(goal) || ignoredGoals.has(goal)
      || !Array.isArray(variants) || variants.length < 2 || variants.length > 4 || !cleanConditions
      || (endsAt !== undefined && !growthTimestamp(endsAt))
      || (windowHours !== undefined && !integer(windowHours, 1, 168))
      || (minimumSubjects !== undefined && !integer(minimumSubjects, 100, 1_000_000))) return

    const cleanVariants: Experiment['variants'] = []
    for (const variant of variants) {
      if (!isGrowthObject(variant) || !isGrowthKey(variant.key) || !integer(variant.weight, 1, 99)
        || cleanVariants.some(entry => entry.key === variant.key)) return
      cleanVariants.push({ key: variant.key, weight: variant.weight })
    }
    if (cleanVariants.reduce((sum, variant) => sum + variant.weight, 0) !== 100) return
    experiments.push({
      key, name: name.trim(), salt, enabled, goal, conditions: cleanConditions, variants: cleanVariants,
      ...(endsAt === undefined ? {} : { endsAt }), ...(windowHours === undefined ? {} : { windowHours }),
      ...(minimumSubjects === undefined ? {} : { minimumSubjects }),
    })
  }
  if (new TextEncoder().encode(JSON.stringify({ experiments })).length <= 59_500) return experiments
}
