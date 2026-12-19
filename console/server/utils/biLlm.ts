import type {H3Event} from 'h3'
import {parseExploreQuery} from '../../shared/reports/exploration.ts'
import {biObject} from '../../shared/bi/types.ts'
import {biPrincipal,authorizeBiQuery} from './biAccess.ts'
import {fetchBiCatalog} from './biSource.ts'
import {biProviderHttp} from './biProviderHttp.ts'
export const biLlmReady=()=>process.env.NUXT_BI_LLM_ENABLED==='true'&&!!process.env.NUXT_BI_LLM_KEY&&/^[A-Za-z0-9._:-]{1,120}$/.test(process.env.NUXT_BI_LLM_MODEL??'')
let active=0
export async function suggestBiLlm(event:H3Event,question:string,consent:boolean){
 if(!consent)throw createError({statusCode:400,statusMessage:'bi_llm_consent_required'})
 if(!biLlmReady())throw createError({statusCode:503,statusMessage:'bi_llm_not_configured'})
 if(!question.trim()||question.length>500||/[\x00-\x1f\x7f]/.test(question))throw createError({statusCode:400,statusMessage:'bi_question_unsupported'})
 if(active>=1)throw createError({statusCode:429,statusMessage:'bi_queries_busy'});active++
 const controller=new AbortController(),abort=()=>controller.abort();event.node.res.once('close',abort)
 try{
  const principal=await biPrincipal(event),catalog=(await fetchBiCatalog(event)).filter(source=>source.id==='events'||String(useRuntimeConfig(event).projectId)==='pastil')
  if(!catalog.length)throw createError({statusCode:403,statusMessage:'bi_access_denied'})
  const names=[...new Set(catalog.flatMap(source=>[...source.dimensions,...source.measures].map(column=>column.id)))],field={type:'string',enum:names}
  const schema={type:'object',additionalProperties:false,required:['supported','query'],properties:{supported:{type:'boolean'},query:{anyOf:[{type:'null'},{type:'object',additionalProperties:false,required:['dataset','days','dimensions','measures','filters','sortBy','descending','limit'],properties:{dataset:{type:'string',enum:catalog.map(source=>source.id)},days:{type:'integer',enum:[7,30,90]},dimensions:{type:'array',items:field},measures:{type:'array',items:field},filters:{type:'array',items:{type:'object',additionalProperties:false,required:['field','operator','value'],properties:{field,operator:{type:'string',enum:['eq','neq','contains','gte','lte']},value:{type:'string'}}}},sortBy:field,descending:{type:'boolean'},limit:{type:'integer'}}}]}}}
  const reply=await biProviderHttp('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+process.env.NUXT_BI_LLM_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:process.env.NUXT_BI_LLM_MODEL,store:false,max_completion_tokens:1400,messages:[{role:'system',content:'Suggest one read-only aggregate query for the allowed catalog. Never execute. No SQL. Use only the listed fields and measures, max 3 dimensions, max 3 measures, max 3 filters, limit 100, days 7/30/90. If the question cannot be represented exactly, supported=false and query=null. Never invent fields or infer permissions. Catalog definitions only: '+JSON.stringify(catalog)},{role:'user',content:question}],response_format:{type:'json_schema',json_schema:{name:'tarantula_bi_query',strict:true,schema}}})},65536,20000,controller.signal)
  if(!reply.ok)throw Error('provider_unavailable')
  const data=JSON.parse(reply.bytes.toString('utf8')),content=data?.choices?.[0]?.message?.content
  if(typeof content!=='string'||content.length>16000||data?.choices?.[0]?.message?.refusal)throw Error('provider_invalid')
  const value:unknown=JSON.parse(content);if(!biObject(value)||value.supported!==true)throw createError({statusCode:400,statusMessage:'bi_question_unsupported'})
  const query=parseExploreQuery(value.query);if(!query||query.limit>100||!catalog.some(source=>source.id===query.dataset))throw createError({statusCode:400,statusMessage:'bi_question_unsupported'})
  if((await biPrincipal(event)).scope!==principal.scope)throw createError({statusCode:403,statusMessage:'bi_access_denied'})
  await authorizeBiQuery(event,query)
  return {query,explanation:'bi_question_review_required',provider:'remote',requiresReview:true}
 }catch(error){if((error as {statusCode?:number}).statusCode)throw error;throw createError({statusCode:503,statusMessage:'bi_llm_unavailable'})}
 finally{active--;event.node.res.removeListener('close',abort);controller.abort()}
}
