import type {H3Event} from 'h3'
import type {SavedDashboard,DashboardResult,DashboardCardResult} from '../../shared/dashboards/definition.ts'
import {executeBiContent,previewBiModel} from './biExecution.ts'
import {biDefinition} from './biContent.ts'
import {dashboardFilters} from './dashboardParameters.ts'
import type {BiModelSpec} from '../../shared/bi/types.ts'
import {parseExploreQuery} from '../../shared/reports/exploration.ts'
import {listExplorations} from './reportDefinitions.ts'
import {fetchBiReport} from './biSource.ts'
import {applyDashboardParameters} from './dashboardParameters.ts'
import {authorizeBiContent} from './biAccess.ts'
import {onBiPolicyChange} from './biRevocation.ts'
export async function renderDashboard(event:H3Event,board:SavedDashboard,source=fetchBiReport,budgetMs=45000,options:{parameters?:Record<string,string>;tab?:string}={}):Promise<DashboardResult>{
 await authorizeBiContent(event,'dashboard',board.id)
 if(options.tab&&!board.spec.tabs?.some(tab=>tab.id===options.tab))throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'})
 const reports=await listExplorations(event),selected=options.tab?board.spec.cards.filter(card=>card.tabId===options.tab):board.spec.cards,cards:DashboardCardResult[]=new Array(selected.length),controller=new AbortController(),response=event.node?.res,saved=event.context?.biExecutingSaved
 if(event.context)event.context.biExecutingSaved=true
 const abort=()=>{if(!response?.writableEnded)controller.abort()};response?.once('close',abort)
 const unregister=onBiPolicyChange(()=>controller.abort());if(response?.destroyed)controller.abort()
 const timer=setTimeout(()=>controller.abort(),Math.min(Math.max(budgetMs,1),45000));let next=0
 async function worker(){while(next<selected.length){const index=next++,card=selected[index]!,report=reports.find(row=>row.id===card.reportId)
  if((card.kind??'explore')==='explore'&&!report){cards[index]={...card,error:'dashboard_report_missing'};continue}
  if(controller.signal.aborted){cards[index]={...card,error:'dashboard_timeout'};continue}
  try{if(card.kind&&card.kind!=='explore'){await authorizeBiContent(event,card.kind,card.reportId);if(card.kind==='model'){const definition=await biDefinition(event,'model',card.reportId),spec=definition.spec as BiModelSpec;cards[index]={...card,biTable:await previewBiModel(event,{...spec,filters:[...spec.filters,...dashboardFilters(board,card.id,options.parameters)]},controller.signal,board.spec.days)}}else{if(dashboardFilters(board,card.id,options.parameters).length)throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'});const result=await executeBiContent(event,card.kind,card.reportId,{signal:controller.signal,days:board.spec.days});cards[index]={...card,biTable:result.tables[0]!.table}}continue}
   await authorizeBiContent(event,'explore',report!.id);const base=parseExploreQuery({...report!.query,days:board.spec.days,from:undefined,to:undefined})!,query=applyDashboardParameters(board,card.id,base,options.parameters);const table=await source(event,query,controller.signal);cards[index]={...card,table,visualization:report!.visualization}}
  catch(error){const code=(error as {statusMessage?:string}).statusMessage;cards[index]={...card,error:controller.signal.aborted?'dashboard_timeout':code==='bi_queries_busy'?'bi_queries_busy':code==='bi_api_not_loaded'?'bi_api_not_loaded':code==='dashboard_parameter_invalid'?'dashboard_parameter_invalid':code?.startsWith('bi_')?'bi_access_denied':'bi_source_unavailable'}}
 }}
 try{await Promise.all([worker(),worker()])}finally{clearTimeout(timer);unregister();response?.off('close',abort);if(event.context)event.context.biExecutingSaved=saved}
 return {id:board.id,name:board.name,version:board.version,days:board.spec.days,columns:board.spec.columns,cards,generatedAt:new Date().toISOString(),...(board.spec.tabs?{tabs:board.spec.tabs}:{}),...(board.spec.parameters?{parameters:board.spec.parameters}:{})}
}

