import {marketingScope,assertMarketingScope} from '../../utils/marketingReport.ts'
import {holdBiWork} from '../../utils/biWork.ts'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store')
 const scope=await marketingScope(event)
 const query=getQuery(event),kind=String(query.kind),days=Number(query.days??7)
 const stages=['','view_item','add_to_cart','begin_checkout','purchase','view_vendor','booking_start','booking_slot_selected','booking_payment_started','booking_paid']
 if(!['map','sessions','friction','segment'].includes(kind)||![7,30].includes(days)||(query.stage!==undefined&&(typeof query.stage!=='string'||!stages.includes(query.stage))))throw createError({statusCode:400,statusMessage:'invalid_interaction_query'})
 const config=useRuntimeConfig(event),url=new URL('/v1/analytics/interactions/'+kind,String(config.apiBase));url.searchParams.set('days',String(days))
 for(const key of kind==='map'?['page','device','resolution','origin']:[ 'session','source','campaign','stage','limit','cursor'])if(typeof query[key]==='string')url.searchParams.set(key,query[key] as string)
 const release=await holdBiWork(event),controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,20000);event.node.res.once('close',abort)
 try{
  await assertMarketingScope(event,scope)
  if(event.node.req.destroyed||event.node.res.destroyed||controller.signal.aborted)throw createError({statusCode:408,statusMessage:'interaction_request_cancelled'})
  const result=await $fetch(url.href,{headers:{'X-Tarantula-Read-Key':String(config.readKey)},signal:controller.signal})
  await assertMarketingScope(event,scope)
  if(controller.signal.aborted||event.node.res.destroyed)throw createError({statusCode:408,statusMessage:'interaction_request_cancelled'})
  return result
 }
 catch(error){
  await assertMarketingScope(event,scope)
  const status=(error as {statusCode?:number}).statusCode
  if(status===403||status===408)throw error
  throw createError({statusCode:status===400?400:503,statusMessage:status===404?'interaction_api_not_loaded':status===400?'invalid_interaction_query':'interaction_report_unavailable'})
 }
 finally{clearTimeout(timer);event.node.res.removeListener('close',abort);controller.abort();release()}
})
