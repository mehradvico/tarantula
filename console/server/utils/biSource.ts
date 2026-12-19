import {marketingExploreDatasets,isMarketingExploreDataset} from '../../shared/reports/marketingDatasets.ts'
import {fetchMarketingExplore} from './marketingExplore.ts'
import type {H3Event} from 'h3'
import {authorizeBiQuery,scopeBiCatalog} from './biAccess.ts'
import {biCacheKey,readBiCache,writeBiCache} from './biResultCache.ts'
import {onBiPolicyChange} from './biRevocation.ts'
import {flattenBiReport,parseBiCatalog,parseExploreQuery,type ExploreQuery} from '../../shared/reports/exploration.ts'
async function source(event:H3Event,path:string,query?:ExploreQuery,signal?:AbortSignal):Promise<unknown>{
 const config=useRuntimeConfig(event),controller=new AbortController(),response=event.node?.res
 const disconnected=()=>{if(!response?.writableEnded)controller.abort()}
 const unregister=onBiPolicyChange(()=>controller.abort())
 const abort=()=>controller.abort();signal?.addEventListener('abort',abort,{once:true})
 if(signal?.aborted)controller.abort()
 response?.once('close',disconnected)
 if(response?.destroyed)controller.abort()
 try{return await $fetch(`${String(config.apiBase).replace(/\/$/,'')}/v1/reports/${path}`,{method:query?'POST':'GET',body:query,headers:{'X-Tarantula-Read-Key':String(config.readKey)},timeout:60000,signal:controller.signal})}
 catch(error){
  const code=(error as {statusCode?:number}).statusCode
  throw createError({statusCode:code===404?503:code===429?429:code===403?403:code===400?400:code===503?503:502,statusMessage:code===404?'bi_api_not_loaded':code===429?'bi_queries_busy':code===403?'project_not_supported':code===400?'invalid_bi_query':'bi_source_unavailable'})
 }finally{unregister();response?.off('close',disconnected);signal?.removeEventListener('abort',abort)}
}
export async function fetchBiCatalog(event:H3Event){
 const data=await source(event,'catalog')
 try{return await scopeBiCatalog(event,[...parseBiCatalog(data),...(String(useRuntimeConfig(event).projectId)==='pastil'?marketingExploreDatasets:[])])}catch{throw createError({statusCode:502,statusMessage:'bi_source_invalid'})}
}
export async function fetchBiReport(event:H3Event,raw:ExploreQuery,signal?:AbortSignal){
 const original=parseExploreQuery(raw)
 if(!original)throw createError({statusCode:400,statusMessage:'invalid_bi_query'})
 const {query,principal}=await authorizeBiQuery(event,original!)
 if(isMarketingExploreDataset(query.dataset))return {...await fetchMarketingExplore(event,query,signal),query:original!}
 const cacheKey=biCacheKey(String(useRuntimeConfig(event).projectId),principal.scope,query),cached=readBiCache<ReturnType<typeof flattenBiReport>>(cacheKey)
 if(cached)return {...cached,query:original!}
 if(query.dataset!=='events'&&String(useRuntimeConfig(event).projectId)!=='pastil')throw createError({statusCode:403,statusMessage:'project_not_supported'})
 const data=await source(event,'query',query,signal)
 try{const table=flattenBiReport(query,data);writeBiCache(cacheKey,table);return {...table,query:original!}}catch{throw createError({statusCode:502,statusMessage:'bi_source_invalid'})}
}

