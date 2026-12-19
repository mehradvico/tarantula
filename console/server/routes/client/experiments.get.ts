import type { ExperimentVersion } from '../../../app/utils/experiments'
import { workspace } from '../../utils/workspace'
import { publicProject } from '../../utils/projectIdentity'
import {timingSafeEqual} from 'node:crypto'
import {assertClientOrigin} from '../../utils/publicConfig.ts'
import {readExperimentState} from '../../utils/growthExperiments.ts'
import {tooMany,clientIp} from '../../utils/rateLimit.ts'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');setHeader(event,'Vary','Origin, X-Tarantula-Key')
 try{if(tooMany('public-experiments:'+clientIp(event),60,60000))throw createError({statusCode:429,statusMessage:'experiment_rate_limited'});const origin=getHeader(event,'origin');assertClientOrigin(event,origin);if(origin)setHeader(event,'Access-Control-Allow-Origin',origin)
 const key=getHeader(event,'x-tarantula-key')??getQuery(event).k,expected=String((useRuntimeConfig(event).public as {writeKey?:string}).writeKey??'');if(typeof key!=='string'||!expected||key.length>200||Buffer.byteLength(key)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(key),Buffer.from(expected)))throw createError({statusCode:401,statusMessage:'unknown_write_key'})
 const state=await readExperimentState(event);if (state.published) return state.published
 if (useRuntimeConfig(event).workspaceFile) {
  const project = await publicProject(event)
  const active = workspace(event, 'experiments').get<ExperimentVersion>('active')?.value
  if (active?.projectId === project.id) return active
 }
 throw createError({statusCode:404,statusMessage:'experiment_not_published'})
 }catch(reason){const error=reason as {statusCode?:number;statusMessage?:string},known=[401,403,404,429].includes(error.statusCode??0);setResponseStatus(event,known?error.statusCode!:503);return {error:known?error.statusMessage:'experiment_unavailable'}}
})
