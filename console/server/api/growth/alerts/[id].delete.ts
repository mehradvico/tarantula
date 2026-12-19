import {assertSameOrigin} from '../../../utils/origin.ts'
import {deleteMetricAlert} from '../../../utils/metricAlerts.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readBody<Record<string,unknown>>(event);return deleteMetricAlert(event,getRouterParam(event,'id')??'',Number(body?.expectedVersion))})
