import {assertSameOrigin} from '../../utils/origin'
import {updateExploration} from '../../utils/reportDefinitions'
import {parseExploreQuery,parseVisualization} from '../../../shared/reports/exploration'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store')
 const body=await readBody<Record<string,unknown>>(event),id=getRouterParam(event,'id'),name=typeof body?.name==='string'?body.name.trim():''
 const query=parseExploreQuery(body?.query),chart=query&&parseVisualization(body?.visualization,query)
 if(!id||!name||name.length>60||/[<>\x00-\x1f\x7f]/.test(name)||!Number.isSafeInteger(body?.expectedVersion)||Number(body.expectedVersion)<1||!query||!chart)throw createError({statusCode:400,statusMessage:'invalid_bi_query'})
 return updateExploration(event,id,name,query,chart,Number(body.expectedVersion))
})
