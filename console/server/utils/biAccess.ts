import {isMarketingExploreDataset} from '../../shared/reports/marketingDatasets.ts'
import {createHash} from 'node:crypto'
import type {H3Event} from 'h3'
import {resolve} from 'node:path'
import {readDefinitions} from './projectDefinitions.ts'
import {biAuditKey} from './biState.ts'
import {parseExploreQuery,type ExploreQuery,type ExploreDataset} from '../../shared/reports/exploration.ts'
import {type BiKind,type BiPrincipal,type BiTable} from '../../shared/bi/types.ts'
import {matchBiFilter} from '../../shared/bi/model.ts'
import {readBiState,biActorUid} from './biState.ts'
export async function biPrincipal(event:H3Event):Promise<BiPrincipal>{
 const state=await readBiState(event),uid=biActorUid(event),member=state.policy.members.find(row=>row.uid===uid)
 let role=state.policy.enabled?member?.role:('owner' as const)
 // Existing internal metric-alert jobs only deliver to the owner-only legacy inbox.
 if(event.context?.biOwnerSystem===true)role='owner'
 if(!role)throw createError({statusCode:403,statusMessage:'bi_access_denied'})
 const scope=createHash('sha256').update(JSON.stringify({project:String(useRuntimeConfig(event).projectId),service:createHash('sha256').update(String(useRuntimeConfig(event).readKey)).digest('hex'),uid,policy:state.policy,schemas:state.sources.map(source=>[source.id,source.table.columns])})).digest('hex')
 return {uid,role,member,policy:state.policy,scope,system:event.context?.biTrustedInternal===true||event.context?.biOwnerSystem===true}
}
export function requireBiRole(principal:BiPrincipal,role:'owner'|'analyst'){
 if(principal.role!=='owner'&&(role==='owner'||principal.role!=='analyst'))throw createError({statusCode:403,statusMessage:'bi_access_denied'})
}
export async function authorizeBiContent(event:H3Event,kind:BiKind,id:string,write=false,principal?:BiPrincipal){
 const user=principal??await biPrincipal(event);if(user.role==='owner')return user
 if(write)requireBiRole(user,'analyst')
 if(kind==='sql'||kind==='report')throw createError({statusCode:403,statusMessage:'bi_access_denied'})
 const state=await readBiState(event),meta=state.metadata.find(row=>row.kind===kind&&row.id===id)
 let folder=meta?.folder??null,owner=meta?.owner??null
 if(!meta){const config=useRuntimeConfig(event),file=kind==='dashboard'?config.dashboardsFile:kind==='sql'?config.sqlQueriesFile:config.reportsFile,key=biAuditKey(event)
  const rows=await readDefinitions<{id:string;ownerUid?:number;folderId?:string|null}>(resolve(String(file)),String(config.projectId),key.length>=32?{key}:undefined),row=rows.find(item=>item.id===id);folder=row?.folderId??null;owner=row?.ownerUid??null
 }
 if(!biContentAllowed(user,{kind,folder,owner},write))throw createError({statusCode:403,statusMessage:'bi_content_denied'})
 return user
}
export async function canBiContent(event:H3Event,kind:BiKind,id:string,write=false,principal?:BiPrincipal){try{await authorizeBiContent(event,kind,id,write,principal);return true}catch(error){if((error as {statusCode?:number}).statusCode===403)return false;throw error}}
export async function authorizeBiCreate(event:H3Event){const principal=await biPrincipal(event);requireBiRole(principal,'analyst');return principal}
export async function authorizeBiQuery(event:H3Event,raw:ExploreQuery):Promise<{query:ExploreQuery;principal:BiPrincipal}>{
 const principal=await biPrincipal(event),query=parseExploreQuery(raw)
 if(!query)throw createError({statusCode:400,statusMessage:'invalid_bi_query'})
 if(principal.role==='viewer'&&!event.context?.biExecutingSaved)throw createError({statusCode:403,statusMessage:'bi_saved_reports_only'})
 if(isMarketingExploreDataset(query.dataset))requireBiRole(principal,'owner')
 if(principal.role==='owner')return {query,principal}
 const rule=principal.member?.rules.find(row=>row.source===query.dataset)
 if(!rule||[...query.dimensions,...query.measures,...query.filters.map(filter=>filter.field)].some(field=>!rule.columns.includes(field)))throw createError({statusCode:403,statusMessage:'bi_column_denied'})
 const filters=[...rule.filters,...query.filters]
 if(filters.length>5)throw createError({statusCode:400,statusMessage:'bi_filter_limit'})
 const guarded=parseExploreQuery({...query,filters});if(!guarded)throw createError({statusCode:403,statusMessage:'bi_data_scope_invalid'})
 return {query:guarded,principal}
}
export async function scopeBiCatalog(event:H3Event,datasets:ExploreDataset[]){
 const user=await biPrincipal(event);if(user.role==='owner')return datasets
 return datasets.flatMap(dataset=>{if(isMarketingExploreDataset(dataset.id))return [];const rule=user.member?.rules.find(item=>item.source===dataset.id);if(!rule)return [];const dimensions=dataset.dimensions.filter(field=>rule.columns.includes(field.id)),measures=dataset.measures.filter(field=>rule.columns.includes(field.id));return measures.length?[{...dataset,dimensions,measures}]:[]})
}
export async function scopeBiTable(event:H3Event,sourceId:string,table:BiTable):Promise<BiTable>{
 const user=await biPrincipal(event);if(user.role==='owner')return table
 const rule=user.member?.rules.find(item=>item.source==='source:'+sourceId)
 if(!rule||rule.filters.some(filter=>!table.columns.some(column=>column.id===filter.field)))throw createError({statusCode:403,statusMessage:'bi_data_scope_invalid'})
 const columns=table.columns.filter(column=>rule.columns.includes(column.id));if(!columns.length)throw createError({statusCode:403,statusMessage:'bi_column_denied'})
 let rows:BiTable['rows'];try{rows=table.rows.filter(row=>rule.filters.every(filter=>matchBiFilter(row[filter.field]??null,table.columns.find(column=>column.id===filter.field)!.type,filter))).map(row=>Object.fromEntries(columns.map(column=>[column.id,row[column.id]??null])))}catch{throw createError({statusCode:403,statusMessage:'bi_data_scope_invalid'})}
 return {...table,columns,rows}
}

export function biContentAllowed(user:BiPrincipal,item:{kind:BiKind;folder:string|null;owner:number|null},write=false):boolean{
 if(user.role==='owner')return true
 if(!item||item.kind==='sql'||item.kind==='report'||!user.member?.folders.includes(item.folder??'unfiled'))return false
 return !write||user.role==='analyst'&&item.owner===user.uid
}
export function biOwnership(user:BiPrincipal){
 const folder=user.role==='owner'||user.member?.folders.includes('unfiled')?null:user.member?.folders[0]
 if(folder===undefined)throw createError({statusCode:403,statusMessage:'bi_content_denied'})
 return {ownerUid:user.uid,folderId:folder}
}
export async function filterBiStored<T extends {id:string;ownerUid?:number;folderId?:string|null}>(event:H3Event,kind:BiKind,rows:T[]):Promise<T[]>{
 const user=await biPrincipal(event);if(user.role==='owner')return rows
 const state=await readBiState(event)
 return rows.filter(row=>{const meta=state.metadata.find(item=>item.kind===kind&&item.id===row.id);return biContentAllowed(user,{kind,folder:meta?meta.folder:row.folderId??null,owner:meta?.owner??row.ownerUid??null})})
}

