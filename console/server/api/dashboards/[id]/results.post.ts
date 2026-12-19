import {assertSameOrigin} from '../../../utils/origin.ts'
import {readSqlBody} from '../../../utils/sqlBody.ts'
import {getDashboard} from '../../../utils/dashboardDefinitions.ts'
import {renderDashboard} from '../../../utils/dashboardResults.ts'
import {holdBiWork} from '../../../utils/biWork.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const id=getRouterParam(event,'id');if(!id)throw createError({statusCode:400,statusMessage:'invalid_dashboard'})
 const release=await holdBiWork(event)
 try{const body=await readSqlBody(event,8192),board=await getDashboard(event,id),parameters:Record<string,string>=Object.create(null)
  if(body.days!==undefined&&(typeof body.days!=='number'||![7,30,90].includes(body.days))||body.tab!==undefined&&typeof body.tab!=='string'||body.parameters!==undefined&&(!body.parameters||typeof body.parameters!=='object'||Array.isArray(body.parameters)))throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'})
  for(const [key,value] of Object.entries(body.parameters??{})){if(typeof value!=='string'||value.length>200)throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'});parameters[key]=value}
  if(Object.keys(parameters).length>5)throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'})
  if(body.days)board.spec={...board.spec,days:body.days as 7|30|90}
  return await renderDashboard(event,board,undefined,45000,{parameters,tab:body.tab as string|undefined})
 }finally{release()}
})
