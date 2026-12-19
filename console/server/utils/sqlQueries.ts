import {randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
import type {H3Event} from 'h3'
import {parseSqlRequest,sqlName,sqlConnectionId,type SqlRequest,type SavedSqlQuery,type SqlQueryRevision} from '../../shared/reports/sql.ts'
import {readBiDefinitions,updateBiOwnerDefinitions as updateBiDefinitions} from './biDefinitions.ts'
const time=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value))
function revision(value:SqlQueryRevision){return !!value&&Number.isSafeInteger(value.version)&&value.version>0&&sqlName(value.name)&&!!parseSqlRequest(value.spec)&&time(value.updatedAt)}
function validate(rows:SavedSqlQuery[]){
 if(rows.length>20||new Set(rows.map(row=>row?.id)).size!==rows.length||new Set(rows.map(row=>row?.name?.toLowerCase())).size!==rows.length||rows.some(row=>!revision(row)||!sqlConnectionId(row.id)||row.id==='pastil'||!time(row.createdAt)||!Array.isArray(row.history)||row.history.length>20||row.history.some((item,index)=>!revision(item)||item.version!==row.version-row.history.length+index)))throw createError({statusCode:503,statusMessage:'sql_queries_unavailable'})
 return rows
}
function location(event:H3Event){const config=useRuntimeConfig(event),project=String(config.projectId??''),path=String(config.sqlQueriesFile??'');if(!project||!path)throw createError({statusCode:503,statusMessage:'sql_queries_unavailable'});return {file:resolve(path),project}}
export async function listSqlQueries(event:H3Event){const {file,project}=location(event);try{return validate(await readBiDefinitions<SavedSqlQuery>(event,file,project))}catch{throw createError({statusCode:503,statusMessage:'sql_queries_unavailable'})}}
export function saveSqlQuery(event:H3Event,id:string|null,name:string,raw:SqlRequest,expectedVersion:number){
 const spec=parseSqlRequest(raw),{file,project}=location(event)
 if(!spec||!sqlName(name)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||(id!==null&&(!sqlConnectionId(id)||id==='pastil')))throw createError({statusCode:400,statusMessage:'invalid_sql_definition'})
 return updateBiDefinitions<SavedSqlQuery,SavedSqlQuery>(event,file,project,rows=>{
  rows=validate(rows);const old=rows.find(row=>row.id===id)
  if(id&&!old)throw createError({statusCode:404,statusMessage:'sql_definition_missing'})
  if((old?.version??0)!==expectedVersion)throw createError({statusCode:409,statusMessage:'sql_definition_conflict'})
  if((!old&&rows.length>=20)||rows.some(row=>row.id!==id&&row.name.toLowerCase()===name.toLowerCase()))throw createError({statusCode:409,statusMessage:'sql_definition_limit_or_name'})
  const at=new Date().toISOString(),history=old?[...old.history,{version:old.version,name:old.name,spec:old.spec,updatedAt:old.updatedAt}].slice(-20):[]
  const saved:SavedSqlQuery={id:old?.id??randomUUID(),name,spec,version:(old?.version??0)+1,createdAt:old?.createdAt??at,updatedAt:at,history}
  return {rows:old?rows.map(row=>row.id===saved.id?saved:row):[...rows,saved],result:saved}
 })
}
export function deleteSqlQuery(event:H3Event,id:string,expectedVersion:number){
 const {file,project}=location(event)
 return updateBiDefinitions<SavedSqlQuery,{ok:true}>(event,file,project,rows=>{
  rows=validate(rows);const old=rows.find(row=>row.id===id);if(!old)throw createError({statusCode:404,statusMessage:'sql_definition_missing'})
  if(!Number.isSafeInteger(expectedVersion)||old.version!==expectedVersion)throw createError({statusCode:409,statusMessage:'sql_definition_conflict'})
  return {rows:rows.filter(row=>row.id!==id),result:{ok:true}}
 })
}
