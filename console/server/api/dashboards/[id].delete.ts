import {assertSameOrigin} from '../../utils/origin'
import {removeDashboard} from '../../utils/dashboardDefinitions'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const id=getRouterParam(event,'id')
 if(!id)throw createError({statusCode:400,statusMessage:'invalid_dashboard'})
 await removeDashboard(event,id);return {ok:true}
})
