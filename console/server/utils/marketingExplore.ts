import type {H3Event} from 'h3'
import type {ExploreQuery} from '../../shared/reports/exploration.ts'
import {aggregateMarketingExplore,marketingExploreRange} from '../../shared/reports/marketingExplore.ts'
import {runMarketingReport,marketingScope,assertMarketingScope} from './marketingReport.ts'
import {readMarketingState} from './marketingWorkspace.ts'
export async function fetchMarketingExplore(event:H3Event,query:ExploreQuery,externalSignal?:AbortSignal){
 const scope=await marketingScope(event),range=marketingExploreRange(query)
 if(externalSignal?.aborted)throw createError({statusCode:408,statusMessage:'marketing_request_cancelled'})
 if(String(useRuntimeConfig(event).projectId)!=='pastil')throw createError({statusCode:403,statusMessage:'project_not_supported'})
 try{
  let table
  if(query.dataset==='marketing_spend'){const state=await readMarketingState(event);table=aggregateMarketingExplore(query,{spend:state.workspace.spend,truncated:false,generatedAt:state.updatedAt??new Date().toISOString()})}
  else{const result=await runMarketingReport(event,{...range,groupBy:query.groupBy??'day',compare:'none',attribution:'last_non_direct'},externalSignal);table=aggregateMarketingExplore(query,{report:result.report,truncated:result.factsTruncated,generatedAt:result.generatedAt})}
  await assertMarketingScope(event,scope)
  if(externalSignal?.aborted)throw createError({statusCode:408,statusMessage:'marketing_request_cancelled'})
  return table
 }catch(error){if((error as {statusCode?:number}).statusCode)throw error;throw createError({statusCode:503,statusMessage:error instanceof Error&&error.message==='marketing_spend_unavailable'?'marketing_spend_unavailable':'marketing_source_unavailable'})}
}
