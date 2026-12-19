import {dirname,resolve} from 'node:path'
import type {H3Event} from 'h3'
import {parseExperimentSpec,parseExperimentSnapshot,type ExperimentSpec,type ExperimentSnapshot} from '../../shared/growth/experiments.ts'
import {readBiDefinitions,updateBiOwnerDefinitions} from './biDefinitions.ts'
import {biPrincipal,requireBiRole} from './biAccess.ts'
export interface ExperimentState{version:number;draft:ExperimentSpec;published:ExperimentSnapshot|null;history:ExperimentSnapshot[]}
function location(event:H3Event){const config=useRuntimeConfig(event);return {file:resolve(dirname(String(config.growthFile)),'experiments.json'),project:String(config.projectId)}}
function initial():ExperimentState{return {version:0,draft:{experiments:[]},published:null,history:[]}}
function validate(rows:ExperimentState[],project:string):ExperimentState{if(!rows.length)return initial();const state=rows[0];if(rows.length!==1||!state||!Number.isSafeInteger(state.version)||state.version<1||!parseExperimentSpec(state.draft)||state.published!==null&&(!parseExperimentSnapshot(state.published)||state.published.projectId!==project||state.published.version>state.version)||!Array.isArray(state.history)||state.history.length>20||state.history.some((item,index)=>!parseExperimentSnapshot(item)||item.projectId!==project||item.version>=state.version||index>0&&item.version<=state.history[index-1]!.version))throw createError({statusCode:503,statusMessage:'experiment_store_unavailable'});return state}
export async function experimentState(event:H3Event){requireBiRole(await biPrincipal(event),'owner');return readExperimentState(event)}
export async function readExperimentState(event:H3Event){const {file,project}=location(event);return validate(await readBiDefinitions<ExperimentState>(event,file,project),project)}
export async function changeExperiments(event:H3Event,expected:number,operation:'save'|'publish'|'rollback',raw?:unknown){
 requireBiRole(await biPrincipal(event),'owner');if(!Number.isSafeInteger(expected)||expected<0)throw createError({statusCode:400,statusMessage:'invalid_experiment'});const {file,project}=location(event)
 return updateBiOwnerDefinitions<ExperimentState,ExperimentState>(event,file,project,rows=>{
  const old=validate(rows,project);if(old.version!==expected)throw createError({statusCode:409,statusMessage:'experiment_version_conflict'});const next:ExperimentState={...old,version:old.version+1}
  if(operation==='save'){const draft=parseExperimentSpec(raw);if(!draft)throw createError({statusCode:400,statusMessage:'invalid_experiment'});next.draft=draft}
  else{const spec=operation==='rollback'?old.history.find(item=>item.version===raw):old.draft;if(!spec)throw createError({statusCode:404,statusMessage:'experiment_revision_missing'});const published:ExperimentSnapshot={...parseExperimentSpec(spec)!,schemaVersion:1,projectId:project,version:next.version,publishedAt:new Date().toISOString()};if(published.experiments.some(row=>row.endsAt&&(Date.parse(row.endsAt)<=Date.now()||Date.parse(row.endsAt)>Date.now()+89*86400000-(row.windowHours??24)*3600000)))throw createError({statusCode:400,statusMessage:'invalid_experiment_end'});next.published=published;next.draft={experiments:published.experiments};next.history=old.published?[...old.history,old.published].slice(-20):old.history}
  return {rows:[next],result:next}
 })
}
