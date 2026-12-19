import {explorationHistory} from '../../../utils/reportDefinitions'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');const id=getRouterParam(event,'id')
 if(!id)throw createError({statusCode:400,statusMessage:'invalid_report_spec'})
 return explorationHistory(event,id)
})
