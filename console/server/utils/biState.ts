import {dirname,resolve} from 'node:path'
import type {H3Event} from 'h3'
import {readDefinitions,updateDefinitions} from './projectDefinitions.ts'
import {readBiWorkspaceRows} from '../../shared/bi/workspace.ts'
import type {BiWorkspace} from '../../shared/bi/types.ts'
import {authRequired,readSession} from './session.ts'
export function biLocation(event:H3Event){const config=useRuntimeConfig(event);return {file:resolve(dirname(String(config.reportsFile)),'bi-workspace.json'),project:String(config.projectId)}}
export function biAuditKey(event:H3Event){return String(process.env.NUXT_BI_AUDIT_SECRET||useRuntimeConfig(event).sessionSecret||'')}
export async function readBiState(event:H3Event):Promise<BiWorkspace>{
 const {file,project}=biLocation(event),key=biAuditKey(event)
 try{return readBiWorkspaceRows(await readDefinitions<BiWorkspace>(file,project,key.length>=32?{key,required:true}:undefined))}
 catch{throw createError({statusCode:503,statusMessage:'bi_workspace_unavailable'})}
}
export function biActorUid(event:H3Event):number{
 const acting=event.context?.biActingUid
 if(event.context?.biTrustedInternal===true&&typeof acting==='number'&&Number.isSafeInteger(acting)&&acting>=0)return acting
 if(event.context?.biOwnerSystem===true||!authRequired()||String(useRuntimeConfig(event).sessionSecret??'').length<32)return 0
 const session=readSession(event);if(!session)throw createError({statusCode:401,statusMessage:'unauthenticated'})
 return session.uid
}
export async function mutateBiState<T>(event:H3Event,expectedVersion:number,action:string,change:(state:BiWorkspace)=>T|Promise<T>):Promise<T>{
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0)throw createError({statusCode:400,statusMessage:'bi_invalid_version'})
 const {file,project}=biLocation(event),key=biAuditKey(event),uid=biActorUid(event)
 return updateDefinitions<BiWorkspace,T>(file,project,async rows=>{
  let state:BiWorkspace;try{state=readBiWorkspaceRows(rows)}catch{throw createError({statusCode:503,statusMessage:'bi_workspace_unavailable'})}
  if(state.version!==expectedVersion)throw createError({statusCode:409,statusMessage:'bi_version_conflict'})
  const result=await change(state);state.version++
  try{readBiWorkspaceRows([state])}catch{throw createError({statusCode:400,statusMessage:'bi_invalid_workspace'})}
  return {rows:[state],result}
 },key.length>=32?{key,uid,action}:undefined)
}
export function biSystemEvent<T extends H3Event>(event:T,uid:number):T{
 event.context.biTrustedInternal=true;event.context.biActingUid=uid;return event
}
