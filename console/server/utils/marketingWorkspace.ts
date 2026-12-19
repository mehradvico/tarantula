import {dirname,resolve} from 'node:path'
import type {H3Event} from 'h3'
import {biPrincipal,requireBiRole} from './biAccess.ts'
import {readBiDefinitions,updateBiOwnerDefinitions} from './biDefinitions.ts'
import {emptyMarketingWorkspace,validateMarketingWorkspace,parseSpendImport,mergeAdSpend,parseBudget,parseAnnotation,parseIssue} from '../../shared/marketing/validation.ts'
import type {MarketingWorkspace} from '../../shared/marketing/contracts.ts'

export interface MarketingState {version:number;updatedAt:string|null;workspace:MarketingWorkspace}
const location=(event:H3Event)=>{const config=useRuntimeConfig(event);return {file:resolve(dirname(String(config.reportsFile)),'marketing-workspace.json'),project:String(config.projectId)}}
function validate(rows:MarketingState[]):MarketingState{
 if(!rows.length)return {version:0,updatedAt:null,workspace:emptyMarketingWorkspace()}
 const state=rows[0]
 if(rows.length!==1||!state||!Number.isSafeInteger(state.version)||state.version<1||typeof state.updatedAt!=='string'||!Number.isFinite(Date.parse(state.updatedAt)))throw Error('invalid_marketing_state')
 return {...state,workspace:validateMarketingWorkspace(state.workspace)}
}
export async function readMarketingState(event:H3Event):Promise<MarketingState>{
 const principal=await biPrincipal(event);requireBiRole(principal,'owner')
 const {file,project}=location(event)
 let state:MarketingState
 try{state=validate(await readBiDefinitions<MarketingState>(event,file,project))}catch{throw createError({statusCode:503,statusMessage:'marketing_store_unavailable'})}
 const current=await biPrincipal(event);requireBiRole(current,'owner')
 if(current.scope!==principal.scope)throw createError({statusCode:403,statusMessage:'bi_access_denied'})
 return state
}
export async function mutateMarketingState(event:H3Event,body:Record<string,unknown>){
 requireBiRole(await biPrincipal(event),'owner')
 if(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<0)throw createError({statusCode:400,statusMessage:'marketing_invalid_version'})
 const {file,project}=location(event)
 return updateBiOwnerDefinitions<MarketingState,MarketingState>(event,file,project,rows=>{
  let current:MarketingState;try{current=validate(rows)}catch{throw createError({statusCode:503,statusMessage:'marketing_store_unavailable'})}
  if(current.version!==body.expectedVersion)throw createError({statusCode:409,statusMessage:'marketing_version_conflict'})
  const workspace=structuredClone(current.workspace)
  try{
   if(body.action==='import_spend'){
    if(typeof body.text!=='string'||body.text.length>1024*1024||!['csv','json'].includes(String(body.format)))throw Error('invalid_import')
    const parsed=parseSpendImport(body.text,body.format as 'csv'|'json')
    if(parsed.errors.length)throw Error('marketing_invalid_import')
    if(!parsed.rows.length)throw Error('marketing_empty_import')
    workspace.spend=mergeAdSpend(workspace.spend,parsed.rows)
   }else if(body.action==='save_budget'){
    const row=parseBudget(body.row);workspace.budgets=[...workspace.budgets.filter(item=>item.id!==row.id),row]
   }else if(body.action==='save_annotation'){
    const row=parseAnnotation(body.row);workspace.annotations=[...workspace.annotations.filter(item=>item.id!==row.id),row]
   }else if(body.action==='save_issue'){
    if(!body.row||typeof body.row!=='object'||Array.isArray(body.row))throw Error('invalid_issue')
    const row=parseIssue({...body.row as object,updatedAt:new Date().toISOString()});workspace.issues=[...workspace.issues.filter(item=>item.id!==row.id),row]
   }else if(body.action==='remove_budget'||body.action==='remove_annotation'){
    if(typeof body.id!=='string'||!workspace[body.action==='remove_budget'?'budgets':'annotations'].some(item=>item.id===body.id))throw Error('invalid_item')
    if(body.action==='remove_budget')workspace.budgets=workspace.budgets.filter(item=>item.id!==body.id)
    else workspace.annotations=workspace.annotations.filter(item=>item.id!==body.id)
   }else throw Error('invalid_action')
   const next={version:current.version+1,updatedAt:new Date().toISOString(),workspace:validateMarketingWorkspace(workspace)}
   return {rows:[next],result:next}
  }catch{throw createError({statusCode:400,statusMessage:'marketing_invalid_change'})}
 })
}
