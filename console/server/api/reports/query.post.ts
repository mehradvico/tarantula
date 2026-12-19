import {assertSameOrigin} from '../../utils/origin'
import {fetchReportTable} from '../../utils/reportSource'
import {parseReportSpec} from '../../../shared/reports/view'
export default defineEventHandler(async event=>{
 assertSameOrigin(event)
 const spec=parseReportSpec(await readBody(event))
 if(!spec)throw createError({statusCode:400,statusMessage:'invalid_report_spec'})
 setHeader(event,'Cache-Control','no-store')
 return fetchReportTable(event,spec)
})
