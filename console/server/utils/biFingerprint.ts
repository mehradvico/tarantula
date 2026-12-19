import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import type {H3Event} from 'h3'
import type {BiKind,BiModelSpec} from '../../shared/bi/types.ts'
import {rawBiDefinitions} from './biContent.ts'
import {readBiState} from './biState.ts'
import {readBiDefinitions} from './biDefinitions.ts'
/** Pin query/config dependencies, not live row values. Monotonic definition versions prevent ABA edits. */
export async function biContentFingerprint(event:H3Event,kind:BiKind,id:string){
 const state=await readBiState(event),raw=await rawBiDefinitions(event),config=useRuntimeConfig(event),connections=config.connectionsFile?await readBiDefinitions<{id:string;version:number}>(event,resolve(String(config.connectionsFile)),String(config.projectId)):[],parts:unknown[]=[],visited=new Set<string>()
 function visit(type:BiKind,key:string){
  const tag=type+':'+key;if(visited.has(tag))return;visited.add(tag);if(visited.size>40)throw createError({statusCode:413,statusMessage:'bi_dependency_limit'})
  const row=type==='model'?state.models.find(item=>item.id===key):type==='dashboard'?raw.dashboards.find(item=>item.id===key):type==='sql'?raw.sql.find(item=>item.id===key):raw.reports.find(item=>item.id===key)
  if(!row)throw createError({statusCode:410,statusMessage:'bi_share_content_changed'})
  parts.push({type,id:key,version:row.version??1,name:row.name,spec:'spec'in row?row.spec:undefined,query:'query'in row?row.query:undefined,visualization:'visualization'in row?row.visualization:undefined})
  if(type==='dashboard')for(const card of (row.spec as {cards:{reportId:string;kind?:Exclude<BiKind,'dashboard'>}[]}).cards)visit(card.kind??'explore',card.reportId)
  if(type==='sql'){const connectionId=(row.spec as {connectionId:string}).connectionId;parts.push({connection:connectionId,version:connectionId==='pastil'?0:connections.find(item=>item.id===connectionId)?.version??'missing'})}
  if(type==='model')for(const input of (row.spec as BiModelSpec).inputs){if(input.kind==='sql')visit('sql',input.queryId!);if(input.kind==='source'){const source=state.sources.find(item=>item.id===input.sourceId);if(!source)throw createError({statusCode:410,statusMessage:'bi_share_content_changed'});parts.push({source:source.id,kind:source.kind,columns:source.table.columns,configuration:source.privateConfig??null})}}
 }
 visit(kind,id);return createHash('sha256').update(JSON.stringify(parts)).digest('hex')
}
