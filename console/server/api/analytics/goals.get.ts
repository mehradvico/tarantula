import {marketingScope,assertMarketingScope} from '../../utils/marketingReport.ts'
import {holdBiWork} from '../../utils/biWork.ts'
import {parseMarketingFacts} from '../../../shared/marketing/validation.ts'
import {tehranDay,shiftDay} from '../../../shared/marketing/analytics.ts'
export default defineEventHandler(async (event) => {
  const scope=await marketingScope(event)
  const { apiBase, readKey } = useRuntimeConfig(event)
  const query = getQuery(event)
  const url = new URL(`${apiBase}/v1/analytics/goals`)
  if (typeof query.days === 'string') url.searchParams.set('days', query.days)
  if (typeof query.goal === 'string') url.searchParams.set('goal', query.goal)

  setHeader(event, 'Cache-Control', 'no-store')
  try {
    const report=await $fetch<Record<string,unknown>>(url.toString(), { headers: { 'X-Tarantula-Read-Key': String(readKey) },timeout:30000 })
    if(query.goal==='purchase'||query.goal==='booking_paid'){
      const to=tehranDay(new Date().toISOString()),from=shiftDay(to,-(Number(query.days)||7)+1)
      let release:(()=>void)|undefined
      try{
        release=await holdBiWork(event)
        const raw=await $fetch(`${String(apiBase).replace(/\/$/,'')}/v1/analytics/marketing`,{query:{from,to},headers:{'X-Tarantula-Read-Key':String(readKey)},timeout:45000})
        const facts=parseMarketingFacts(raw),available=facts.sources.some(source=>source.id==='commerce'&&source.available)
        const matching=facts.conversions.filter(row=>row.type===query.goal)
        report.serverConfirmed={available,count:available&&!facts.truncated?new Set(matching.map(row=>row.id)).size:null,truncated:facts.truncated,from,to,timeZone:'Asia/Tehran'}
      }catch{report.serverConfirmed={available:false,count:null,truncated:false,from,to,timeZone:'Asia/Tehran'}}
      finally{release?.()}
    }
    await assertMarketingScope(event,scope)
    return report
  } catch (error) {
    const err = error as { statusCode?: number; data?: { error?: string } }
    const code = err.statusCode === 404 ? 'analytics_api_not_loaded' : err.data?.error ?? 'api_unreachable'
    throw createError({ statusCode: err.statusCode ?? 502, statusMessage: code })
  }
})
