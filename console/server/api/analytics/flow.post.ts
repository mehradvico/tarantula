import {biPrincipal,requireBiRole} from '../../utils/biAccess.ts'
import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {holdBiWork} from '../../utils/biWork.ts'
import {onBiPolicyChange} from '../../utils/biRevocation.ts'
import {flowPath,validPageFlow} from '../../../shared/analytics/page-flow.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const principal=await biPrincipal(event);requireBiRole(principal,'owner')
 const body=await readSqlBody(event,8192)
 if(![7,30].includes(Number(body.days))||!Array.isArray(body.trail)||body.trail.length>6||!body.trail.every(flowPath)||body.snapshotAt!==undefined&&(typeof body.snapshotAt!=='string'||body.snapshotAt.length>40))throw createError({statusCode:400,statusMessage:'invalid_flow_query'})
 const release=await holdBiWork(event),config=useRuntimeConfig(event),controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,35000),unregister=onBiPolicyChange(abort);event.node.res.once('close',abort);if(event.node.res.destroyed)abort()
 try{
  const value=await $fetch<unknown>(new URL('/v1/analytics/flow',String(config.apiBase)).href,{method:'POST',body:{days:Number(body.days),trail:body.trail,...(body.snapshotAt?{snapshotAt:body.snapshotAt}:{})},headers:{'X-Tarantula-Read-Key':String(config.readKey)},signal:controller.signal})
  if(!validPageFlow(value)||value.days!==Number(body.days)||body.trail.length>0&&JSON.stringify(value.trail)!==JSON.stringify(body.trail)||body.snapshotAt&&Date.parse(value.snapshotAt)!==Date.parse(body.snapshotAt))throw createError({statusCode:502,statusMessage:'flow_response_invalid'})
  if((await biPrincipal(event)).scope!==principal.scope)throw createError({statusCode:403,statusMessage:'bi_access_denied'})
  return value
 }catch(error){
  if(['flow_response_invalid','bi_access_denied'].includes((error as {statusMessage?:string}).statusMessage??''))throw error
  const status=(error as {statusCode?:number}).statusCode
  throw createError({statusCode:status===400?400:status===429?429:503,statusMessage:status===404?'flow_api_not_loaded':status===400?'invalid_flow_snapshot':status===429?'bi_queries_busy':'flow_report_unavailable'})
 }finally{clearTimeout(timer);unregister();event.node.res.removeListener('close',abort);controller.abort();release()}
})
