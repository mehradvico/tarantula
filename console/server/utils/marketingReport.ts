import type {H3Event} from 'h3'
import {biPrincipal,requireBiRole} from './biAccess.ts'
import {readMarketingState} from './marketingWorkspace.ts'
import {parseMarketingFacts,parseMarketingFilters} from '../../shared/marketing/validation.ts'
import {buildMarketingReport,commerceRecordsTruncated,comparisonRange} from '../../shared/marketing/analytics.ts'
import type {MarketingFilters,MarketingReportOptions} from '../../shared/marketing/contracts.ts'
import {readMarketingExperimentDefinitions} from './marketingExperiments.ts'
import {buildMarketingExperimentReport} from '../../shared/marketing/experiments.ts'
import {marketingSourceFailure} from '../../shared/marketing/sourceErrors.ts'

export async function marketingScope(event:H3Event){const principal=await biPrincipal(event);requireBiRole(principal,'owner');return principal.scope}
export async function assertMarketingScope(event:H3Event,scope:string){if(await marketingScope(event)!==scope)throw createError({statusCode:403,statusMessage:'bi_access_denied'})}
function historyStart(day:string){const date=new Date(day+'T00:00:00Z');date.setUTCDate(date.getUTCDate()-30);return date.getUTCFullYear()<1?'0001-01-01':date.toISOString().slice(0,10)}
async function facts(event:H3Event,filters:Pick<MarketingFilters,'from'|'to'>,signal:AbortSignal){
 const config=useRuntimeConfig(event),from=historyStart(filters.from)
 let raw:unknown
 try{raw=await $fetch(`${String(config.apiBase).replace(/\/$/,'')}/v1/analytics/marketing`,{query:{from,to:filters.to},headers:{'X-Tarantula-Read-Key':String(config.readKey)},signal,timeout:45000})}
 catch(error){throw createError(marketingSourceFailure(error,'transport',signal.aborted))}
 try{
  if(signal.aborted)throw Error('cancelled')
  const parsed=parseMarketingFacts(raw)
  if(parsed.from!==from||parsed.to!==filters.to)throw Error('invalid_period')
  return parsed
 }catch(error){throw createError(marketingSourceFailure(error,'response',signal.aborted))}
}
export async function runMarketingReport(event:H3Event,input:unknown,externalSignal?:AbortSignal,options:Pick<MarketingReportOptions,'independentCommerceCoverage'>={}){
 const scope=await marketingScope(event)
 let filters:MarketingFilters;try{filters=parseMarketingFilters(input)}catch{throw createError({statusCode:400,statusMessage:'marketing_invalid_filters'})}
 // Reserve thirty history days inside the bounded backend window for reproducible attribution.
 if((Date.parse(filters.to)-Date.parse(filters.from))/86400000>335)throw createError({statusCode:400,statusMessage:'marketing_period_too_large'})
 const state=await readMarketingState(event),controller=new AbortController(),abort=()=>{if(!event.node.res.writableEnded)controller.abort()},timer=setTimeout(()=>controller.abort(),90000)
 const cancel=()=>controller.abort();externalSignal?.addEventListener('abort',cancel,{once:true});if(externalSignal?.aborted)cancel()
 event.node.res.once('close',abort)
 try{
  const current=await facts(event,filters,controller.signal),range=comparisonRange(filters)
  const comparisonFacts=range?await facts(event,range,controller.signal):undefined
  const report=buildMarketingReport(current,state.workspace.spend,filters,{budgets:state.workspace.budgets,annotations:state.workspace.annotations,issues:state.workspace.issues,comparisonFacts,...options})
  try{report.experiments=buildMarketingExperimentReport(current,report.details.conversions,await readMarketingExperimentDefinitions(event))}
  catch(error){if((error as {statusCode?:number}).statusCode===403)throw error;report.experiments={status:'descriptive',rows:[],coverage:{matchedConversions:0,unmatchedConversions:report.details.conversions.length,ambiguousConversions:0,invalidExposures:0},warnings:['Experiment definitions are unavailable; paid outcomes have not been estimated.']}}
  // Identity keys are used only within the server-side cohort/attribution calculation.
  report.details.conversions=report.details.conversions.map(row=>({...row,userKey:null,anonymousId:null}))
  report.details.sessions=report.details.sessions.map(row=>({...row,anonymousId:null,userKey:null}))
  await assertMarketingScope(event,scope)
  if(controller.signal.aborted)throw createError({statusCode:408,statusMessage:'marketing_request_cancelled'})
  return {report,scope,factsTruncated:current.truncated,...(options.independentCommerceCoverage?{financeTruncated:commerceRecordsTruncated(current)}:{}),version:state.version,updatedAt:state.updatedAt,generatedAt:current.generatedAt}
 }finally{clearTimeout(timer);event.node.res.removeListener('close',abort);externalSignal?.removeEventListener('abort',cancel);controller.abort()}
}

