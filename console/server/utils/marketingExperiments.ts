import type {H3Event} from 'h3'
import {biPrincipal,requireBiRole} from './biAccess.ts'
import {readExperimentState} from './growthExperiments.ts'
import type {MarketingExperimentDefinition} from '../../shared/marketing/experiments.ts'

/** Read only exact retained published revisions; never include the mutable draft or private assignment inputs. */
export async function readMarketingExperimentDefinitions(event:H3Event):Promise<MarketingExperimentDefinition[]>{
  const before=await biPrincipal(event);requireBiRole(before,'owner')
  const state=await readExperimentState(event)
  const after=await biPrincipal(event);requireBiRole(after,'owner')
  if(after.scope!==before.scope)throw createError({statusCode:403,statusMessage:'bi_access_denied'})
  return [...state.history,...(state.published?[state.published]:[])].flatMap(snapshot=>snapshot.experiments.filter(experiment=>experiment.enabled).map(experiment=>({
    experiment:experiment.key,name:experiment.name,revision:snapshot.version,publishedAt:snapshot.publishedAt,
    endsAt:experiment.endsAt??null,windowHours:experiment.windowHours??24,variants:experiment.variants.map(variant=>variant.key)
  })))
}
