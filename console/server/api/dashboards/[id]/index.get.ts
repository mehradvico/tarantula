import {getDashboard} from '../../../utils/dashboardDefinitions.ts'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');const id=getRouterParam(event,'id');if(!id)throw createError({statusCode:400,statusMessage:'invalid_dashboard'});return getDashboard(event,id)})
