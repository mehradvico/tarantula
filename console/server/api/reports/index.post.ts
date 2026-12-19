import {assertSameOrigin} from '../../utils/origin'
import {saveReport,saveExploration} from '../../utils/reportDefinitions'
import {parseReportSpec} from '../../../shared/reports/view'
import {parseExploreQuery,parseVisualization} from '../../../shared/reports/exploration'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store')
 const body=await readBody<Record<string,unknown>>(event),name=typeof body?.name==='string'?body.name.trim():''
 if(!name||name.length>60||/[<>\x00-\x1f\x7f]/.test(name))throw createError({statusCode:400,statusMessage:'invalid_report_spec'})
 if(body?.type==='explore'){
  const query=parseExploreQuery(body.query),chart=query&&parseVisualization(body.visualization,query)
  if(!query||!chart)throw createError({statusCode:400,statusMessage:'invalid_bi_query'})
  return saveExploration(event,name,query,chart)
 }
 const spec=parseReportSpec(body?.spec)
 if(body?.type!==undefined||!spec)throw createError({statusCode:400,statusMessage:'invalid_report_spec'})
 return saveReport(event,name,spec)
})
