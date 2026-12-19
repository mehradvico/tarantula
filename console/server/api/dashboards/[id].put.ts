import {assertSameOrigin} from '../../utils/origin'
import {saveDashboard} from '../../utils/dashboardDefinitions'
import {parseDashboardSpec} from '../../../shared/dashboards/definition'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readBody<Record<string,unknown>>(event),spec=parseDashboardSpec(body?.spec),id=getRouterParam(event,'id'),name=typeof body?.name==='string'?body.name.trim():''
 if(!id||!spec||!Number.isSafeInteger(body?.expectedVersion))throw createError({statusCode:400,statusMessage:'invalid_dashboard'})
 return saveDashboard(event,name,spec,id,Number(body.expectedVersion))
})
