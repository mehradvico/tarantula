import {getDashboard} from '../../../utils/dashboardDefinitions'
import {renderDashboard} from '../../../utils/dashboardResults'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');const id=getRouterParam(event,'id')
 if(!id)throw createError({statusCode:400,statusMessage:'invalid_dashboard'})
 const board=await getDashboard(event,id),days=getQuery(event).days
 if(days!==undefined){if(typeof days!=='string'||!['7','30','90'].includes(days))throw createError({statusCode:400,statusMessage:'invalid_dashboard'});board.spec={...board.spec,days:Number(days) as 7|30|90}}
 return renderDashboard(event,board)
})
