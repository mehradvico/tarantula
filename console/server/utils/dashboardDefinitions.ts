import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
import type {H3Event} from 'h3'
import {dashboardName,parseDashboardSpec,type DashboardSpec,type SavedDashboard} from '../../shared/dashboards/definition.ts'
import {biDefinition} from './biContent.ts'
import {parseBiFilters} from '../../shared/bi/model.ts'
import {parseExploreQuery} from '../../shared/reports/exploration.ts'
import {readBiDefinitions,updateBiDefinitions} from './biDefinitions.ts'
import {listExplorations} from './reportDefinitions.ts'
import {authorizeBiContent,biPrincipal,biOwnership,filterBiStored,requireBiRole} from './biAccess.ts'
function location(event:H3Event){const config=useRuntimeConfig(event);return {file:resolve(String(config.dashboardsFile)),project:String(config.projectId)}}
function validate(rows:SavedDashboard[]){if(rows.length>20||new Set(rows.map(row=>row?.id)).size!==rows.length||new Set(rows.map(row=>row?.name)).size!==rows.length||rows.some(row=>!row||typeof row.id!=='string'||!row.id||!dashboardName(row.name)||!parseDashboardSpec(row.spec)||!Number.isSafeInteger(row.version)||row.version<1||!Number.isFinite(Date.parse(row.createdAt))||!Number.isFinite(Date.parse(row.updatedAt))||row.history!==undefined&&(!Array.isArray(row.history)||row.history.length>20||row.history.some(item=>!dashboardName(item.name)||!parseDashboardSpec(item.spec)||!Number.isSafeInteger(item.version)||item.version<1))))throw createError({statusCode:503,statusMessage:'dashboard_definitions_invalid'});return rows}
export async function listDashboards(event:H3Event){const {file,project}=location(event);return filterBiStored(event,'dashboard',validate(await readBiDefinitions<SavedDashboard>(event,file,project)))}
export async function getDashboard(event:H3Event,id:string){await authorizeBiContent(event,'dashboard',id);const board=(await listDashboards(event)).find(row=>row.id===id);if(!board)throw createError({statusCode:404,statusMessage:'dashboard_not_found'});return board}
export async function saveDashboard(event:H3Event,name:string,raw:DashboardSpec,id?:string,expectedVersion?:number){
 const spec=parseDashboardSpec(raw);if(!dashboardName(name)||!spec||id!==undefined&&(!Number.isSafeInteger(expectedVersion)||Number(expectedVersion)<1))throw createError({statusCode:400,statusMessage:'invalid_dashboard'})
 const reports=await listExplorations(event)
 if(spec.cards.some(card=>(card.kind??'explore')==='explore'&&!reports.some(report=>report.id===card.reportId)))throw createError({statusCode:400,statusMessage:'dashboard_report_missing'})
 for(const card of spec.cards){await authorizeBiContent(event,card.kind??'explore',card.reportId);if(card.kind&&card.kind!=='explore')await biDefinition(event,card.kind,card.reportId)}
 for(const parameter of spec.parameters??[])for(const cardId of parameter.cards){const card=spec.cards.find(row=>row.id===cardId)!;if(card.kind&&card.kind!=='explore'&&card.kind!=='model')throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'});if((card.kind??'explore')==='explore'){const report=reports.find(row=>row.id===card.reportId)!;if(parameter.defaultValue&&!parseExploreQuery({...report.query,filters:[...report.query.filters,{field:parameter.field,operator:parameter.operator,value:parameter.defaultValue}]}))throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'})}else{const model=await biDefinition(event,'model',card.reportId);if(!parseBiFilters([{field:parameter.field,operator:parameter.operator,value:parameter.defaultValue}])||!(model.spec as {outputs:{id:string}[]}).outputs.some(output=>output.id===parameter.field))throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'})}}

 const {file,project}=location(event)
 return updateBiDefinitions<SavedDashboard,SavedDashboard>(event,file,project,async input=>{
  const user=await biPrincipal(event);requireBiRole(user,'analyst');if(id)await authorizeBiContent(event,'dashboard',id,true,user)
  const rows=validate(input),current=id?rows.find(row=>row.id===id):undefined
  if(id&&!current)throw createError({statusCode:404,statusMessage:'dashboard_not_found'});if(current&&current.version!==expectedVersion)throw createError({statusCode:409,statusMessage:'dashboard_version_conflict'});if(!current&&rows.length>=20||rows.some(row=>row.id!==id&&row.name===name))throw createError({statusCode:409,statusMessage:'dashboard_name_or_limit'})
  const now=new Date().toISOString(),history=current?[...(current.history??[]),{version:current.version,name:current.name,spec:current.spec,updatedAt:current.updatedAt}].slice(-20):[]
  const result:SavedDashboard={id:current?.id??randomUUID(),name,spec,version:(current?.version??0)+1,createdAt:current?.createdAt??now,updatedAt:now,history,...(current?{ownerUid:current.ownerUid,folderId:current.folderId}:biOwnership(user))}
  return {rows:current?rows.map(row=>row.id===current.id?result:row):[...rows,result],result}
 })
}
export async function removeDashboard(event:H3Event,id:string){const {file,project}=location(event);return updateBiDefinitions<SavedDashboard,void>(event,file,project,async input=>{await authorizeBiContent(event,'dashboard',id,true);const rows=validate(input);if(!rows.some(row=>row.id===id))throw createError({statusCode:404,statusMessage:'dashboard_not_found'});return {rows:rows.filter(row=>row.id!==id),result:undefined}})}
