import {biId,biKinds,type BiKind,type BiModelSpec} from '../../../shared/bi/types.ts'
import {authorizeBiContent,biPrincipal,requireBiRole} from '../../utils/biAccess.ts'
import {biDefinition} from '../../utils/biContent.ts'
import {parseDashboardSpec} from '../../../shared/dashboards/definition.ts'
import {parseSqlRequest} from '../../../shared/reports/sql.ts'
import {parseExploreQuery} from '../../../shared/reports/exploration.ts'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');const query=getQuery(event),kind=query.kind as BiKind,id=query.id
 if(!biKinds.includes(kind)||!biId(id))throw createError({statusCode:400,statusMessage:'bi_invalid_content'})
 requireBiRole(await biPrincipal(event),'analyst');await authorizeBiContent(event,kind,id)
 const definition=await biDefinition(event,kind,id),nodes:{id:string;label:string;type:string}[]=[{id:kind+':'+id,label:definition.name,type:kind}],edges:{from:string;to:string}[]=[]
 function source(sourceId:string,type:string,label:string){if(!nodes.some(node=>node.id===sourceId))nodes.push({id:sourceId,type,label});edges.push({from:sourceId,to:kind+':'+id})}
 if(kind==='model')for(const input of (definition.spec as BiModelSpec).inputs)source(input.kind==='query'?'dataset:'+input.query!.dataset:input.kind==='source'?'source:'+input.sourceId:'sql:'+input.queryId,input.kind,input.kind==='query'?input.query!.dataset:input.sourceId??input.queryId!)
 else if(kind==='explore'){const spec=parseExploreQuery(definition.query);if(spec)source('dataset:'+spec.dataset,'dataset',spec.dataset)}
 else if(kind==='dashboard'){const spec=parseDashboardSpec(definition.spec);if(spec)for(const card of spec.cards){await authorizeBiContent(event,card.kind??'explore',card.reportId);source((card.kind??'explore')+':'+card.reportId,card.kind??'explore',card.title)}}
 else if(kind==='sql'){const spec=parseSqlRequest(definition.spec);if(spec)source('connection:'+spec.connectionId,'connection',spec.connectionId)}
 else if(kind==='report'&&definition.type==='marketing')for(const id of ['marketing_sessions','marketing_orders','marketing_bookings','marketing_events','marketing_ad_spend'])source('dataset:'+id,'dataset',id)
 return {nodes,edges,version:definition.version??1,sqlTablesInferred:false}
})
