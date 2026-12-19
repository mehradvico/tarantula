import {getMarketingAlerts} from '../../../utils/marketingAlerts.ts'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');return getMarketingAlerts(event)})
