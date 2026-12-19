import {assertSameOrigin} from '../../utils/origin'
import {saveDashboard} from '../../utils/dashboardDefinitions'
import {parseDashboardSpec} from '../../../shared/dashboards/definition'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readBody<Record<string,unknown>>(event),spec=parseDashboardSpec(body?.spec),name=typeof body?.name==='string'?body.name.trim():''
 if(!spec)throw createError({statusCode:400,statusMessage:'invalid_dashboard'})
 return saveDashboard(event,name,spec)
})
