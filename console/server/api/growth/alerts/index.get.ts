import {webhookStatus} from '../../../utils/alertWebhook.ts'
import {getMetricAlerts} from '../../../utils/metricAlerts.ts'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');return getMetricAlerts(event).then(state=>({...state,provider:webhookStatus()}))})
