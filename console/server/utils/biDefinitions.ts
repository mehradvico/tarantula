import {biPrincipal,requireBiRole} from './biAccess.ts'
import type {H3Event} from 'h3'
import {readDefinitions,updateDefinitions} from './projectDefinitions.ts'
import {biActorUid,biAuditKey} from './biState.ts'
export function readBiDefinitions<T>(event:H3Event,file:string,project:string){const key=biAuditKey(event);return readDefinitions<T>(file,project,key.length>=32?{key}:undefined)}
export function updateBiDefinitions<T,R>(event:H3Event,file:string,project:string,action:(rows:T[])=>{rows:T[];result:R}|Promise<{rows:T[];result:R}>){
 const key=biAuditKey(event)
 return updateDefinitions<T,R>(file,project,action,key.length>=32?{key,uid:biActorUid(event),action:'definitions:'+event.method.toLowerCase()}:undefined)
}

export function updateBiOwnerDefinitions<T,R>(event:H3Event,file:string,project:string,action:(rows:T[])=>{rows:T[];result:R}|Promise<{rows:T[];result:R}>){
 return updateBiDefinitions<T,R>(event,file,project,async rows=>{requireBiRole(await biPrincipal(event),'owner');return action(rows)})
}
