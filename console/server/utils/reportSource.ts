import {biPrincipal,requireBiRole} from './biAccess.ts'
import type {H3Event} from 'h3'
import {buildReportTable,type ReportSpec} from '../../shared/reports/view.ts'

/** Approved aggregate endpoints only; no user-provided URL, SQL, project or read key. */
export async function fetchReportTable(event: H3Event,spec: ReportSpec) {
 requireBiRole(await biPrincipal(event),'owner')
 const config=useRuntimeConfig(event),business=spec.dataset==='products'||spec.dataset==='services'
 if(business&&String(config.projectId)!=='pastil')throw createError({statusCode:403,statusMessage:'project_not_supported'})
 const endpoint=business?'vendor-performance':'events'
 const query: Record<string,string|number>={days:spec.days}
 if(business)query.kind=spec.dataset==='products'?'store':spec.kind
 let data: Record<string,unknown>
 try {data=await $fetch<Record<string,unknown>>(`${String(config.apiBase).replace(/\/$/,'')}/v1/analytics/${endpoint}`,{query,headers:{'X-Tarantula-Read-Key':String(config.readKey)},timeout:60000})}
 catch(error){const err=error as {statusCode?:number};throw createError({statusCode:err.statusCode===404?503:502,statusMessage:err.statusCode===404?'analytics_api_not_loaded':'report_source_unavailable'})}
 if(business&&data.eligibilityFiltered!==true)throw createError({statusCode:503,statusMessage:'analytics_eligibility_update_required'})
 if(business&&data.businessAvailable!==true)throw createError({statusCode:503,statusMessage:'report_source_unavailable'})
 const sources: Record<string,string>={daily:'daily',event_types:'eventTypes',pages:'topPages',products:'products',services:'services'}
 const key=sources[spec.dataset]
 const rows=key?data[key]:undefined
 if(!Array.isArray(rows)||rows.some(row=>!row||typeof row!=='object'||Array.isArray(row)))throw createError({statusCode:502,statusMessage:'report_source_invalid'})
 try{return buildReportTable(spec,rows)}catch{throw createError({statusCode:502,statusMessage:'report_source_invalid'})}
}
