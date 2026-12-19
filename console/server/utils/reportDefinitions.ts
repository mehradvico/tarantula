import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
import type {H3Event} from 'h3'
import {parseReportSpec,type ReportSpec} from '../../shared/reports/view.ts'
import {parseExploreQuery,parseVisualization,type ExploreQuery,type Visualization} from '../../shared/reports/exploration.ts'
import {readBiDefinitions,updateBiDefinitions} from './biDefinitions.ts'
import {authorizeBiContent,authorizeBiQuery,biPrincipal,filterBiStored,requireBiRole,biOwnership} from './biAccess.ts'
export interface SavedReport{id:string;name:string;spec:ReportSpec;createdAt:string;ownerUid?:number;folderId?:string|null}
export interface ExplorationRevision{version:number;name:string;query:ExploreQuery;visualization:Visualization;updatedAt:string}
export interface SavedExploration extends ExplorationRevision{type:'explore';id:string;createdAt:string;history:ExplorationRevision[];ownerUid?:number;folderId?:string|null}
type Definition=SavedReport|SavedExploration
const validName=(name:unknown):name is string=>typeof name==='string'&&name.trim()===name&&!!name&&name.length<=60&&!/[<>\x00-\x1f\x7f]/.test(name)
const date=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value))
function revision(value:ExplorationRevision){return !!value&&Number.isSafeInteger(value.version)&&value.version>0&&validName(value.name)&&!!parseExploreQuery(value.query)&&!!parseVisualization(value.visualization,value.query)&&date(value.updatedAt)}
function validate(rows:Definition[]){
 if(rows.length>50||new Set(rows.map(row=>row?.id)).size!==rows.length||new Set(rows.map(row=>row?.name)).size!==rows.length||rows.some(row=>!row||typeof row.id!=='string'||!row.id||!validName(row.name)||!date(row.createdAt)||('type'in row?(row.type!=='explore'||!revision(row)||!Array.isArray(row.history)||row.history.length>20||row.history.some((item,index)=>!revision(item)||item.version!==row.version-row.history.length+index)):!parseReportSpec(row.spec))))throw createError({statusCode:503,statusMessage:'report_definitions_invalid'});return rows
}
function location(event:H3Event){const config=useRuntimeConfig(event);return {file:resolve(String(config.reportsFile)),project:String(config.projectId)}}
async function all(event:H3Event){const {file,project}=location(event);return validate(await readBiDefinitions<Definition>(event,file,project))}
export async function listReports(event:H3Event){return filterBiStored(event,'report',(await all(event)).filter((row):row is SavedReport=>!('type'in row)))}
export async function listExplorations(event:H3Event){return filterBiStored(event,'explore',(await all(event)).filter((row):row is SavedExploration=>'type'in row&&row.type==='explore'))}
function ensureName(rows:Definition[],name:string,id?:string){if(!validName(name))throw createError({statusCode:400,statusMessage:'invalid_report_spec'});if(!id&&rows.length>=50||rows.some(row=>row.id!==id&&row.name===name))throw createError({statusCode:409,statusMessage:'report_name_or_limit'})}
function configuration(query:ExploreQuery,visualization:Visualization){const parsed=parseExploreQuery(query),chart=parsed&&parseVisualization(visualization,parsed);if(!parsed||!chart)throw createError({statusCode:400,statusMessage:'invalid_bi_query'});return {query:parsed,visualization:chart}}
export async function saveReport(event:H3Event,name:string,spec:ReportSpec){
 const parsed=parseReportSpec(spec);if(!parsed)throw createError({statusCode:400,statusMessage:'invalid_report_spec'});const {file,project}=location(event)
 return updateBiDefinitions<Definition,SavedReport>(event,file,project,async input=>{const user=await biPrincipal(event);requireBiRole(user,'owner');const rows=validate(input);ensureName(rows,name);const result:SavedReport={id:randomUUID(),name,spec:parsed,createdAt:new Date().toISOString(),...biOwnership(user)};return {rows:[...rows,result],result}})
}
export async function saveExploration(event:H3Event,name:string,query:ExploreQuery,visualization:Visualization){
 const spec=configuration(query,visualization),{file,project}=location(event)
 return updateBiDefinitions<Definition,SavedExploration>(event,file,project,async input=>{
  const user=await biPrincipal(event);requireBiRole(user,'analyst');await authorizeBiQuery(event,spec.query)
  const rows=validate(input);ensureName(rows,name);const now=new Date().toISOString(),result:SavedExploration={type:'explore',id:randomUUID(),name,...spec,createdAt:now,updatedAt:now,version:1,history:[],...biOwnership(user)}
  return {rows:[...rows,result],result}
 })
}
export async function updateExploration(event:H3Event,id:string,name:string,query:ExploreQuery,visualization:Visualization,expectedVersion:number){
 const spec=configuration(query,visualization),{file,project}=location(event)
 return updateBiDefinitions<Definition,SavedExploration>(event,file,project,async input=>{
  await authorizeBiContent(event,'explore',id,true);await authorizeBiQuery(event,spec.query)
  const rows=validate(input),current=rows.find((row):row is SavedExploration=>row.id===id&&'type'in row&&row.type==='explore')
  if(!current)throw createError({statusCode:404,statusMessage:'report_not_found'});if(current.version!==expectedVersion)throw createError({statusCode:409,statusMessage:'report_version_conflict'});ensureName(rows,name,id)
  const {version,name:oldName,query:oldQuery,visualization:oldChart,updatedAt}=current,result:SavedExploration={...current,name,...spec,version:version+1,updatedAt:new Date().toISOString(),history:[...current.history,{version,name:oldName,query:oldQuery,visualization:oldChart,updatedAt}].slice(-20)}
  return {rows:rows.map(row=>row.id===id?result:row),result}
 })
}
export async function explorationHistory(event:H3Event,id:string){requireBiRole(await biPrincipal(event),'analyst');await authorizeBiContent(event,'explore',id);const current=(await listExplorations(event)).find(row=>row.id===id);if(!current)throw createError({statusCode:404,statusMessage:'report_not_found'});return {version:current.version,revisions:current.history}}
export async function removeReport(event:H3Event,id:string){
 const {file,project}=location(event)
 return updateBiDefinitions<Definition,void>(event,file,project,async input=>{const rows=validate(input),old=rows.find(row=>row.id===id);if(!old)throw createError({statusCode:404,statusMessage:'report_not_found'});await authorizeBiContent(event,'type'in old?'explore':'report',id,true);return {rows:rows.filter(row=>row.id!==id),result:undefined}})
}
