import {assertSameOrigin} from '../../utils/origin'
import {removeReport} from '../../utils/reportDefinitions'
export default defineEventHandler(async event=>{
 assertSameOrigin(event)
 await removeReport(event,String(getRouterParam(event,'id')??''))
 setHeader(event,'Cache-Control','no-store');setResponseStatus(event,204)
})
