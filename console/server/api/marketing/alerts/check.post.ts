import {assertSameOrigin} from '../../../utils/origin.ts'
import {readSqlBody} from '../../../utils/sqlBody.ts'
import {checkMarketingAlerts} from '../../../utils/marketingAlerts.ts'
import {marketingScope,assertMarketingScope} from '../../../utils/marketingReport.ts'
import {tooMany,clientIp} from '../../../utils/rateLimit.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const scope=await marketingScope(event),body=await readSqlBody(event,1024)
 if(Object.keys(body).length)throw createError({statusCode:400,statusMessage:'marketing_invalid_alert_check'})
 if(tooMany('marketing-alert-check:'+clientIp(event),1,60000))throw createError({statusCode:429,statusMessage:'marketing_alert_check_limited'})
 const controller=new AbortController(),abort=()=>{if(!event.node.res.writableEnded)controller.abort()};event.node.res.once('close',abort)
 try{const result=await checkMarketingAlerts(event,{signal:controller.signal});await assertMarketingScope(event,scope);return result}finally{event.node.res.off('close',abort);controller.abort()}
})
