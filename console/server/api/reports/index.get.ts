import {listReports,listExplorations} from '../../utils/reportDefinitions'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');const type=getQuery(event).type
 if(type!==undefined&&type!=='explore')throw createError({statusCode:400,statusMessage:'invalid_report_spec'})
 return type==='explore'?listExplorations(event):listReports(event)
})
