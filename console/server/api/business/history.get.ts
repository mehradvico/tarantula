import { marketingScope, assertMarketingScope } from '../../utils/marketingReport.ts'
import { holdBiWork } from '../../utils/biWork.ts'
import { parseHistoryQuery, parseHistoryReport } from '../../../shared/business/history.ts'
export default defineEventHandler(async event => {
 setHeader(event,'Cache-Control','no-store')
 const scope=await marketingScope(event),config=useRuntimeConfig(event)
 if(String(config.projectId)!=='pastil') throw createError({statusCode:403,statusMessage:'history_project_denied'})
 let query; try { query=parseHistoryQuery(getQuery(event)) } catch { throw createError({statusCode:400,statusMessage:'history_invalid_query'}) }
 const release=await holdBiWork(event),controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,45000)
 event.node.res.once('close',abort)
 try {
  if(event.node.req.destroyed || event.node.res.destroyed)controller.abort()
  let raw:unknown
  try { raw=await $fetch(`${String(config.apiBase).replace(/\/$/,'')}/v1/business/history`,{query:Object.fromEntries(Object.entries(query).filter(([,value])=>value!==null)),headers:{'X-Tarantula-Read-Key':String(config.readKey)},signal:controller.signal,timeout:45000}) }
  catch { await assertMarketingScope(event,scope); throw createError({statusCode:502,statusMessage:'history_source_unavailable'}) }
  await assertMarketingScope(event,scope)
  try { const report=parseHistoryReport(raw); if(JSON.stringify(report.query)!==JSON.stringify(query))throw Error('query_mismatch'); return report }
  catch { throw createError({statusCode:502,statusMessage:'history_source_invalid'}) }
 } finally { clearTimeout(timer);event.node.res.removeListener('close',abort);controller.abort();release() }
})

