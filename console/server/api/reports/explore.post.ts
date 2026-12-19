import {assertSameOrigin} from '../../utils/origin'
import {fetchBiReport} from '../../utils/biSource'
import {parseExploreQuery} from '../../../shared/reports/exploration'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store')
 const query=parseExploreQuery(await readBody(event))
 if(!query)throw createError({statusCode:400,statusMessage:'invalid_bi_query'})
 return fetchBiReport(event,query)
})
