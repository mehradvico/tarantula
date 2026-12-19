import {assertSameOrigin} from '../../../utils/origin.ts'
import {saveMetricAlert} from '../../../utils/metricAlerts.ts'
import {parseAlertSpec} from '../../../../shared/growth/alerts.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readBody<Record<string,unknown>>(event),spec=parseAlertSpec(body?.spec)
 if(!spec||!(body?.id===null||typeof body?.id==='string')||!Number.isSafeInteger(body.expectedVersion))throw createError({statusCode:400,statusMessage:'invalid_alert'})
 return saveMetricAlert(event,body.id as string|null,spec,Number(body.expectedVersion))
})
