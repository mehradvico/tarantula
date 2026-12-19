import type { H3Event } from 'h3'
import { workspace } from './workspace'
import type { GrowthSnapshot, GrowthSpec } from '../../app/utils/growthSnapshots'

export function growthDocuments(event: H3Event) {
  const kind = getRouterParam(event, 'kind')
  if (kind !== 'config' && kind !== 'messages') throw createError({ statusCode: 404, statusMessage: 'unknown_growth_snapshot' })
  const store = workspace(event, 'growth-snapshots')
  return {
    kind, store,
    draft: () => store.get<GrowthSpec>(`${kind}:draft`),
    active: () => store.get<GrowthSnapshot>(`${kind}:active`),
  } as const
}
