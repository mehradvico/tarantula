import {assertSameOrigin} from '../../../../utils/origin.ts'
import {readMetricAlert} from '../../../../utils/metricAlerts.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');return readMetricAlert(event,getRouterParam(event,'id')??'')})
