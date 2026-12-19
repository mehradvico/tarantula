import {assertClientOrigin} from '../../utils/publicConfig.ts'
import {tooMany,clientIp} from '../../utils/rateLimit.ts'
export default defineEventHandler(event=>{
 setHeader(event,'Cache-Control','no-store');setHeader(event,'Vary','Origin')
 if(tooMany('config-preflight:'+clientIp(event),120,60000))throw createError({statusCode:429,statusMessage:'config_rate_limited'})
 const origin=getHeader(event,'origin');assertClientOrigin(event,origin)
 if(origin)setHeader(event,'Access-Control-Allow-Origin',origin)
 setHeader(event,'Access-Control-Allow-Methods','GET, OPTIONS');setHeader(event,'Access-Control-Allow-Headers','X-Tarantula-Key');setHeader(event,'Access-Control-Max-Age','600');setResponseStatus(event,204);return null
})
