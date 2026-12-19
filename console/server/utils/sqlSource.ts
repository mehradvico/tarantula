import {biPrincipal,requireBiRole} from './biAccess.ts'
import {onBiPolicyChange} from './biRevocation.ts'
import type {H3Event} from 'h3'
import {parseSqlReport,parseSqlSchema,type SqlPrivateSource,type SqlRequest} from '../../shared/reports/sql.ts'
async function body(response:Response,max=2300000):Promise<unknown>{
 if(Number(response.headers.get('content-length'))>max){await response.body?.cancel();throw createError({statusCode:502,statusMessage:'sql_response_too_large'})}
 const reader=response.body?.getReader();if(!reader)throw createError({statusCode:502,statusMessage:'sql_source_invalid'})
 const parts:Uint8Array[]=[];let length=0,done=false
 try{
  while(true){const chunk=await reader.read();if(chunk.done){done=true;break}length+=chunk.value.byteLength;if(length>max)throw createError({statusCode:502,statusMessage:'sql_response_too_large'});parts.push(chunk.value)}
  const combined=new Uint8Array(length);let offset=0;for(const part of parts){combined.set(part,offset);offset+=part.length}
  try{return JSON.parse(new TextDecoder().decode(combined))}catch{throw createError({statusCode:502,statusMessage:'sql_source_invalid'})}
 }finally{if(!done)await reader.cancel().catch(()=>{});reader.releaseLock()}
}
async function source(event:H3Event,kind:'schema'|'sql',payload:unknown,signal?:AbortSignal):Promise<unknown>{
 requireBiRole(await biPrincipal(event),'owner')
 const config=useRuntimeConfig(event),controller=new AbortController(),response=event.node?.res
 const abort=()=>controller.abort(),disconnected=()=>{if(!response?.writableEnded)abort()};response?.once('close',disconnected);if(response?.destroyed||signal?.aborted)abort();signal?.addEventListener('abort',abort,{once:true})
 const unregister=onBiPolicyChange(abort)
 const timer=setTimeout(abort,60000)
 try{
  const reply=await fetch(new URL('/v1/bi/'+kind,String(config.apiBase)).href,{method:'POST',headers:{'Content-Type':'application/json','X-Tarantula-Read-Key':String(config.readKey)},body:JSON.stringify(payload),signal:controller.signal})
  if(reply.status===404||reply.status===429){await reply.body?.cancel();throw createError({statusCode:reply.status===429?429:503,statusMessage:reply.status===429?'bi_queries_busy':'sql_api_not_loaded'})}
  if(!reply.ok){
   let code='sql_source_unavailable';try{const data=await body(reply,4096) as {error?:string};if(['sql_source_not_readonly','sql_source_not_allowed','sql_source_not_configured','sql_not_allowed','sql_result_too_wide','sql_query_budget_exceeded','invalid_sql_query','invalid_sql_source'].includes(data?.error??''))code=data.error!}catch{}
   throw createError({statusCode:[400,403,413,503].includes(reply.status)?reply.status:502,statusMessage:code})
  }
  const result=await body(reply);requireBiRole(await biPrincipal(event),'owner');return result
 }catch(error){if((error as {statusMessage?:string})?.statusMessage)throw error;throw createError({statusCode:503,statusMessage:'sql_source_unavailable'})}
 finally{clearTimeout(timer);unregister();response?.off('close',disconnected);signal?.removeEventListener('abort',abort)}
}
export async function fetchSqlSchema(event:H3Event,connection:SqlPrivateSource|null,signal?:AbortSignal){const parsed=parseSqlSchema(await source(event,'schema',{source:connection},signal));if(!parsed)throw createError({statusCode:502,statusMessage:'sql_source_invalid'});return parsed}
export async function fetchSqlQuery(event:H3Event,connection:SqlPrivateSource|null,request:SqlRequest,signal?:AbortSignal){const parsed=parseSqlReport(request,await source(event,'sql',{source:connection,sql:request.sql,parameters:request.parameters,limit:request.limit},signal));if(!parsed)throw createError({statusCode:502,statusMessage:'sql_source_invalid'});return parsed}
