import type {H3Event} from 'h3'
import {parseDiagnosticQuery,parseDiagnosticReport,type DiagnosticQuery} from '../../shared/diagnostics/report.ts'
export async function fetchDiagnostics(event:H3Event,raw:DiagnosticQuery){
 const query=parseDiagnosticQuery(raw);if(!query)throw createError({statusCode:400,statusMessage:'invalid_diagnostics_query'})
 const config=useRuntimeConfig(event),controller=new AbortController(),response=event.node?.res
 const close=()=>{if(!response?.writableEnded)controller.abort()};response?.once('close',close);if(response?.destroyed)controller.abort()
 let data:unknown
 try{data=await $fetch(`${String(config.apiBase).replace(/\/$/,'')}/v1/diagnostics`,{query:{kind:query.kind,days:query.days,...(query.version?{version:query.version}:{})},headers:{'X-Tarantula-Read-Key':String(config.readKey)},signal:controller.signal,timeout:60000})}
 catch(reason){const code=(reason as {statusCode?:number}).statusCode;throw createError({statusCode:code===404?503:code===429?429:code===503?503:502,statusMessage:code===404?'diagnostics_api_not_loaded':code===429?'bi_queries_busy':'diagnostics_source_unavailable'})}
 finally{response?.off('close',close)}
 const report=parseDiagnosticReport(query,data);if(!report)throw createError({statusCode:502,statusMessage:'diagnostics_source_invalid'});return report
}
