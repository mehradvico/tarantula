import {exploreMeasureAdditive} from '../../shared/reports/marketingDatasets.ts'
import {renderDashboard} from './dashboardResults.ts'
import type {H3Event} from 'h3'
import {type BiKind,type BiModelSpec,type BiTable,type BiColumn,type Cell} from '../../shared/bi/types.ts'
import {evaluateBiModel,parseBiModel} from '../../shared/bi/model.ts'
import {parseExploreQuery,type ExploreQuery,type ExploreTable} from '../../shared/reports/exploration.ts'
import {parseReportSpec} from '../../shared/reports/view.ts'
import {parseSqlRequest} from '../../shared/reports/sql.ts'
import {parseDashboardSpec} from '../../shared/dashboards/definition.ts'
import {authorizeBiContent,biPrincipal,requireBiRole,scopeBiTable} from './biAccess.ts'
import {readBiState} from './biState.ts'
import {biDefinition} from './biContent.ts'
import {fetchBiReport} from './biSource.ts'
import {fetchReportTable} from './reportSource.ts'
import {resolveSqlConnection} from './sqlConnections.ts'
import {fetchSqlQuery} from './sqlSource.ts'
import {parseSavedMarketingSpec,resolveSavedMarketingFilters} from '../../shared/marketing/saved.ts'
import {runMarketingReport} from './marketingReport.ts'
import {marketingExportResult} from './marketingExport.ts'
export interface BiRunResult{kind:BiKind;id:string;title:string;version:number;tables:{id:string;title:string;table:BiTable}[];generatedAt:string}
export function exploreBiTable(table:ExploreTable):BiTable{return {columns:table.columns.map(column=>({...column,additive:exploreMeasureAdditive(table.query.dataset,column.id)})),rows:table.rows.map(row=>Object.fromEntries(table.columns.map(column=>[column.id,row[column.id]===null?null:String(row[column.id]??'')]))),truncated:table.truncated,generatedAt:table.generatedAt,groupBy:table.query.groupBy??'day',lineage:[table.query.dataset]}}
function budget(event:H3Event,external?:AbortSignal){const controller=new AbortController(),response=event.node?.res,abort=()=>controller.abort(),disconnected=()=>{if(!response?.writableEnded)abort()};response?.once('close',disconnected);external?.addEventListener('abort',abort,{once:true});if(external?.aborted||response?.destroyed)abort();const timer=setTimeout(abort,45000);return {signal:controller.signal,close(){clearTimeout(timer);response?.off('close',disconnected);external?.removeEventListener('abort',abort);controller.abort()}}}
async function sqlTable(event:H3Event,id:string,signal?:AbortSignal):Promise<BiTable>{
 const user=await biPrincipal(event);requireBiRole(user,'owner');await authorizeBiContent(event,'sql',id)
 const definition=await biDefinition(event,'sql',id),spec=parseSqlRequest(definition.spec);if(!spec)throw createError({statusCode:503,statusMessage:'sql_queries_unavailable'})
 const result=await fetchSqlQuery(event,await resolveSqlConnection(event,spec.connectionId),spec,signal),used=new Set<string>()
 const columns:BiColumn[]=result.data.columns.map((column,index)=>{let name=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(column.name)&&!['constructor','prototype','__proto__'].includes(column.name)?column.name:'c'+(index+1);let suffix=1;while(used.has(name))name='c'+(index+1)+'_'+suffix++;used.add(name);return {id:name,label:column.name||'Column '+(index+1),type:column.type,additive:false}})
 return {columns,rows:result.data.rows.map(row=>Object.fromEntries(columns.map((column,index)=>[column.id,row[index]??null]))),truncated:result.data.truncated||result.data.truncatedCells,generatedAt:result.generatedAt,lineage:['sql:'+id,'connection:'+spec.connectionId]}
}
export async function previewBiModel(event:H3Event,raw:BiModelSpec,signal?:AbortSignal,days?:7|30|90):Promise<BiTable>{
 const user=await biPrincipal(event);if(!event.context.biExecutingSaved)requireBiRole(user,'analyst')
 const spec=parseBiModel(raw);if(!spec)throw createError({statusCode:400,statusMessage:'bi_invalid_model'})
 const state=await readBiState(event),tables=new Map<string,BiTable>(),limit=budget(event,signal)
 try{
  for(const input of spec.inputs){if(limit.signal.aborted)throw createError({statusCode:503,statusMessage:'bi_model_budget'})
   if(input.kind==='query'){const query=parseExploreQuery({...input.query,...(days?{days,from:undefined,to:undefined}:{})});if(!query)throw createError({statusCode:400,statusMessage:'bi_invalid_model'});tables.set(input.alias,exploreBiTable(await fetchBiReport(event,query,limit.signal)))}
   else if(input.kind==='sql')tables.set(input.alias,await sqlTable(event,input.queryId!,limit.signal))
   else{const source=state.sources.find(row=>row.id===input.sourceId);if(!source)throw createError({statusCode:404,statusMessage:'bi_source_missing'});tables.set(input.alias,await scopeBiTable(event,source.id,source.table))}
  }
  try{return evaluateBiModel(spec,tables,limit.signal)}catch(error){throw createError({statusCode:400,statusMessage:(error as Error).message.startsWith('bi_')?(error as Error).message:'bi_model_invalid'})}
 }finally{limit.close()}
}
export async function executeBiContent(event:H3Event,kind:BiKind,id:string,options:{signal?:AbortSignal;days?:7|30|90;parameters?:Record<string,string>;tab?:string}={}):Promise<BiRunResult>{
 await authorizeBiContent(event,kind,id);const definition=await biDefinition(event,kind,id),limit=budget(event,options.signal),saved=event.context.biExecutingSaved
 event.context.biExecutingSaved=true
 try{
  const tables:BiRunResult['tables']=[]
  if(kind==='explore'){
   const query=parseExploreQuery({...definition.query as object,...(options.days?{days:options.days,from:undefined,to:undefined}:{})});if(!query)throw createError({statusCode:503,statusMessage:'bi_content_unavailable'})
   tables.push({id,title:definition.name,table:{...exploreBiTable(await fetchBiReport(event,query,limit.signal)),visualization:definition.visualization as BiTable['visualization']}})
  }else if(kind==='model')tables.push({id,title:definition.name,table:await previewBiModel(event,definition.spec as BiModelSpec,limit.signal,options.days)})
  else if(kind==='sql')tables.push({id,title:definition.name,table:await sqlTable(event,id,limit.signal)})
  else if(kind==='report'){
   if(definition.type==='marketing'){
    requireBiRole(await biPrincipal(event),'owner')
    const spec=parseSavedMarketingSpec(definition.spec),filters=resolveSavedMarketingFilters(spec)
    if(options.days!==undefined||options.tab||options.parameters&&Object.keys(options.parameters).length)throw createError({statusCode:400,statusMessage:'marketing_saved_options_unsupported'})
    const output=await runMarketingReport(event,filters,limit.signal),result=marketingExportResult(output.report,spec.board,output.version,output.generatedAt)
    result.kind='report';result.id=id;result.title=definition.name;result.version=definition.version??1
    if(Buffer.byteLength(JSON.stringify(result),'utf8')>4*1024*1024)throw createError({statusCode:413,statusMessage:'bi_result_too_large'})
    return result
   }
   requireBiRole(await biPrincipal(event),'owner');const spec=parseReportSpec({...definition.spec as object,...(options.days?{days:options.days,from:undefined,to:undefined}:{})});if(!spec)throw createError({statusCode:503,statusMessage:'bi_content_unavailable'})
   const table=await fetchReportTable(event,spec);tables.push({id,title:definition.name,table:{columns:table.columns,rows:table.rows.map(row=>Object.fromEntries(table.columns.map(column=>[column.id,row[column.id]===null?null:String(row[column.id]??'')]))),truncated:table.truncated||table.sourceLimited,generatedAt:table.generatedAt,lineage:[spec.dataset]}})
  }else{
   const spec=parseDashboardSpec(definition.spec);if(!spec)throw createError({statusCode:503,statusMessage:'bi_content_unavailable'})
   const board={id:definition.id,name:definition.name,version:definition.version??1,createdAt:definition.createdAt,updatedAt:definition.updatedAt??definition.createdAt,spec:{...spec,days:options.days??spec.days}}
   const rendered=await renderDashboard(event,board,(_event,query)=>fetchBiReport(_event,query,limit.signal),45000,{parameters:options.parameters,tab:options.tab})
   let bytes=0
   for(const card of rendered.cards){if((!card.table&&!card.biTable)||card.error)throw createError({statusCode:503,statusMessage:card.error??'dashboard_source_unavailable'})
    const table=card.biTable??exploreBiTable(card.table!);if(card.visualization)table.visualization=card.visualization;bytes+=Buffer.byteLength(JSON.stringify(table),'utf8');if(bytes>4*1024*1024)throw createError({statusCode:413,statusMessage:'bi_result_too_large'});tables.push({id:card.id,title:card.title,table})
   }
  }
  const result={kind,id,title:definition.name,version:definition.version??1,tables,generatedAt:new Date().toISOString()}
  if(Buffer.byteLength(JSON.stringify(result),'utf8')>4*1024*1024)throw createError({statusCode:413,statusMessage:'bi_result_too_large'})
  return result
 }finally{event.context.biExecutingSaved=saved;limit.close()}
}
export async function drillBiTable(event:H3Event,raw:unknown,row:Record<string,unknown>,next:string){
 const query=parseExploreQuery(raw);if(!query||typeof next!=='string')throw createError({statusCode:400,statusMessage:'bi_invalid_drill'})
 // HAVING predicates describe parent groups and cannot be copied to smaller child groups truthfully.
 const sourceDimensions:Record<string,string[]>={events:['day','event','page','referrer','country'],product_sales:['day','product'],service_bookings:['day','kind','vendor','service','package']}
 if(!sourceDimensions[query.dataset]?.includes(next)||query.filters.some(filter=>query.measures.includes(filter.field)))throw createError({statusCode:400,statusMessage:'bi_drill_requires_dimension_filters'})
 const filters=[...query.filters]
 for(const field of query.dimensions){const value=row[field];if(typeof value!=='string'||value.length>200)throw createError({statusCode:400,statusMessage:'bi_invalid_drill'});if(!filters.some(filter=>filter.field===field&&filter.operator==='eq'&&filter.value===value))filters.push({field,operator:'eq',value})}
 const child=parseExploreQuery({...query,dimensions:[next],filters,sortBy:query.measures[0],descending:true})
 if(!child)throw createError({statusCode:400,statusMessage:'bi_filter_limit'})
 return fetchBiReport(event,child)
}


