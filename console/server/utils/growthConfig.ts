import {resolve} from 'node:path'
import type {H3Event} from 'h3'
import {parseGrowthSpec,parsePublishedConfig,type GrowthSpec,type PublishedConfig} from '../../shared/growth/config.ts'
import {readBiDefinitions,updateBiOwnerDefinitions} from './biDefinitions.ts'
export interface GrowthState {version:number;draft:GrowthSpec;published:PublishedConfig|null;history:PublishedConfig[];updatedAt:string}
const cache=new Map<string,{until:number;value:PublishedConfig|null}>()
function location(event:H3Event){const config=useRuntimeConfig(event),project=String(config.projectId),file=resolve(String(config.growthFile));return {file,project,key:file+'\0'+project}}
function initial():GrowthState{return {version:0,draft:{flags:[]},published:null,history:[],updatedAt:'1970-01-01T00:00:00.000Z'}}
function validate(rows:GrowthState[],project:string):GrowthState{
 if(!rows.length)return initial()
 const current=rows[0]
 if(rows.length!==1||!current||!Number.isSafeInteger(current.version)||current.version<1||!parseGrowthSpec(current.draft)||(current.published!==null&&(!parsePublishedConfig(current.published)||current.published.projectId!==project||current.published.version>current.version))||!Array.isArray(current.history)||current.history.length>20||current.history.some((item,index)=>!parsePublishedConfig(item)||item.projectId!==project||item.version>=current.version||(index>0&&item.version<=current.history[index-1]!.version))||typeof current.updatedAt!=='string'||!Number.isFinite(Date.parse(current.updatedAt)))throw createError({statusCode:503,statusMessage:'growth_config_invalid'})
 return current
}
export async function getGrowthConfig(event:H3Event){const {file,project}=location(event);return validate(await readBiDefinitions<GrowthState>(event,file,project),project)}
function change(event:H3Event,expectedVersion:number,action:(current:GrowthState,project:string)=>GrowthState){
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0)throw createError({statusCode:400,statusMessage:'invalid_growth_version'})
 const {file,project,key}=location(event)
 return updateBiOwnerDefinitions<GrowthState,GrowthState>(event,file,project,rows=>{
  const current=validate(rows,project);if(current.version!==expectedVersion)throw createError({statusCode:409,statusMessage:'growth_version_conflict'})
  const result=action(current,project);cache.delete(key);return {rows:[result],result}
 })
}
export function saveGrowthDraft(event:H3Event,raw:GrowthSpec,expectedVersion:number){
 const draft=parseGrowthSpec(raw);if(!draft)throw createError({statusCode:400,statusMessage:'invalid_growth_config'})
 return change(event,expectedVersion,current=>({...current,version:current.version+1,draft,updatedAt:new Date().toISOString()}))
}
function publish(current:GrowthState,project:string,spec:GrowthSpec):GrowthState{
 const version=current.version+1,at=new Date().toISOString(),published:PublishedConfig={schemaVersion:1,projectId:project,version,publishedAt:at,...parseGrowthSpec(spec)!}
 return {version,draft:parseGrowthSpec(spec)!,published,history:current.published?[...current.history,current.published].slice(-20):current.history,updatedAt:at}
}
export function publishGrowthConfig(event:H3Event,expectedVersion:number){return change(event,expectedVersion,(current,project)=>publish(current,project,current.draft))}
export function rollbackGrowthConfig(event:H3Event,publishedVersion:number,expectedVersion:number){
 return change(event,expectedVersion,(current,project)=>{
  const snapshot=current.history.find(item=>item.version===publishedVersion)
  if(!snapshot)throw createError({statusCode:404,statusMessage:'growth_version_not_found'})
  return publish(current,project,snapshot)
 })
}
export async function publishedGrowthConfig(event:H3Event){
 const {key}=location(event),stored=cache.get(key)
 if(stored&&stored.until>Date.now())return stored.value
 const current=await getGrowthConfig(event),value=current.published?parsePublishedConfig(current.published):null
 if(cache.size>=8)cache.delete(cache.keys().next().value!)
 cache.set(key,{value,until:Date.now()+1000});return value
}
