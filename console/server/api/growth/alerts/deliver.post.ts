import {assertSameOrigin} from '../../../utils/origin.ts'
import {processAlertDeliveries} from '../../../utils/alertDelivery.ts'
import {tooMany,clientIp} from '../../../utils/rateLimit.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');if(tooMany('alert-delivery:'+clientIp(event),4,60000))throw createError({statusCode:429,statusMessage:'growth_rate_limited'});return processAlertDeliveries(event)})
