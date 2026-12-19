import {publicConfiguration,assertClientOrigin} from '../../utils/publicConfig.ts'
import {tooMany,clientIp} from '../../utils/rateLimit.ts'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');setHeader(event,'Vary','Origin, X-Tarantula-Key')
 try{
  if(tooMany('public-config:'+clientIp(event),120,60000)){setHeader(event,'Retry-After','60');throw createError({statusCode:429,statusMessage:'config_rate_limited'})}
  const query=getQuery(event),key=getHeader(event,'x-tarantula-key')??query.k,origin=getHeader(event,'origin')
  assertClientOrigin(event,origin);if(origin)setHeader(event,'Access-Control-Allow-Origin',origin)
  const result=await publicConfiguration(event,typeof key==='string'?key:'',origin)
  setHeader(event,'Cache-Control','public, max-age=60');return result
 }catch(reason){
  // Returning a structured failure preserves no-store/Vary; Nitro's error renderer may replace headers.
  const error=reason as {statusCode?:number;statusMessage?:string},known=[401,403,404,429,503].includes(error.statusCode??0)
  setResponseStatus(event,known?error.statusCode!:503)
  return {error:known?error.statusMessage??'growth_not_available':'growth_not_available'}
 }
})
