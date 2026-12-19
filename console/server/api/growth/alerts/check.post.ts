import {assertSameOrigin} from '../../../utils/origin.ts'
import {checkMetricAlerts} from '../../../utils/metricAlerts.ts'
import {tooMany,clientIp} from '../../../utils/rateLimit.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');if(tooMany('alerts-check:'+clientIp(event),1,60000))throw createError({statusCode:429,statusMessage:'alerts_check_limited'});return checkMetricAlerts(event)})
