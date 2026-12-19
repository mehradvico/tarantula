import {createHash,randomBytes,randomUUID} from 'node:crypto'
import type {H3Event} from 'h3'
import {biField,biId,biKinds,biName,biObject,type BiKind,type BiModel,type BiSource,type BiWorkspace} from '../../shared/bi/types.ts'
import {typeBiSource} from '../../shared/bi/schema.ts'
import {parseBiModel} from '../../shared/bi/model.ts'
import {parseBiPolicy} from '../../shared/bi/workspace.ts'
import {importBiCsv,importBiJson} from '../../shared/bi/sources.ts'
import {readBiState,mutateBiState} from './biState.ts'
import {biPrincipal,requireBiRole,authorizeBiContent,biContentAllowed} from './biAccess.ts'
import {allBiContent,biDefinition} from './biContent.ts'
import {fetchBiHttp,openBiHttp,sealBiHttp,validateBiHttp} from './biHttpSource.ts'
import {clearBiCache} from './biResultCache.ts'
import {biContentFingerprint} from './biFingerprint.ts'
import {biMailTargets,biMailReady} from './biMail.ts'
import {notifyBiPolicyChange} from './biRevocation.ts'
import {nextSubscriptionAt,type BiSubscriptionZone} from '../../shared/bi/subscriptionTime.ts'
const invalid=()=>createError({statusCode:400,statusMessage:'bi_invalid_workspace'})
function target(raw:Record<string,unknown>){if(!biKinds.includes(raw.kind as BiKind)||!biId(raw.id))throw invalid();return {kind:raw.kind as BiKind,id:raw.id}}
export async function publicBiWorkspace(event:H3Event){
 const state=await readBiState(event),user=await biPrincipal(event),content=await allBiContent(event)
 return {version:state.version,sourceSyncAvailable:process.env.NUXT_BI_SOURCE_SYNC==='true',role:user.role,uid:user.uid,policyEnabled:state.policy.enabled,scope:user.scope,
  folders:state.folders.filter(folder=>user.role==='owner'||user.member?.folders.includes(folder.id)),
  content:content.filter(row=>biContentAllowed(user,row)),
  models:user.role==='viewer'?[]:state.models.filter(model=>biContentAllowed(user,content.find(row=>row.kind==='model'&&row.id===model.id)!)).map(model=>({...model,owner:content.find(row=>row.kind==='model'&&row.id===model.id)?.owner??model.owner})),
  sources:state.sources.flatMap(source=>{const rule=user.member?.rules.find(row=>row.source==='source:'+source.id);if(user.role!=='owner'&&!rule)return [];return [{id:source.id,name:source.name,kind:source.kind,version:source.version,owner:source.owner,updatedAt:source.updatedAt,endpointHost:source.endpointHost,sync:source.sync,rows:user.role==='owner'?source.table.rows.length:null,columns:source.table.columns.filter(column=>user.role==='owner'||rule!.columns.includes(column.id))}]}),
  policy:user.role==='owner'?state.policy:undefined,
  shares:user.role==='owner'?state.shares.map(({hash,...share})=>share):[],
  subscriptions:state.subscriptions.filter(row=>user.role==='owner'||row.owner===user.uid),
  inbox:state.inbox.map(row=>row.email&&['pending','sending'].includes(row.email.status)&&Date.now()-Date.parse(row.createdAt)>180000?{...row,email:{...row.email,status:'unknown' as const}}:row).filter(delivery=>delivery.owner===user.uid&&delivery.scope===user.scope&&content.some(item=>{const subscription=state.subscriptions.find(row=>row.id===delivery.subscriptionId);return subscription&&item.kind===subscription.kind&&item.id===subscription.contentId&&item.version===delivery.contentVersion&&biContentAllowed(user,item)}))}
}
export async function changeBiWorkspace(event:H3Event,body:unknown,signal?:AbortSignal){
 if(!biObject(body)||typeof body.operation!=='string'||!Number.isSafeInteger(body.expectedVersion))throw invalid()
 let user=await biPrincipal(event);const operation=body.operation;const authorize=()=>{if(operation!=='inbox.read')requireBiRole(user,operation.startsWith('model.')||operation==='metadata.save'?'analyst':'owner')};authorize()
 const before=await readBiState(event);if(before.version!==body.expectedVersion)throw createError({statusCode:409,statusMessage:'bi_version_conflict'})
 let freshSource:BiSource|undefined
 if(operation==='source.import'){
  if(!biName(body.name)||typeof body.text!=='string'||!['csv','json'].includes(String(body.format)))throw invalid()
  let table;try{table=body.format==='csv'?importBiCsv(body.text,typeof body.delimiter==='string'?body.delimiter:','):importBiJson(body.text)}catch(error){throw createError({statusCode:400,statusMessage:(error as Error).message.startsWith('bi_')?(error as Error).message:'bi_source_shape'})}
  const old=biId(body.id)?before.sources.find(row=>row.id===body.id):undefined;if(body.id&&(!old||old.kind!=='table'))throw createError({statusCode:404,statusMessage:'bi_source_missing'});const at=new Date().toISOString();freshSource={id:old?.id??randomUUID(),name:body.name,kind:'table',version:(old?.version??0)+1,owner:old?.owner??user.uid,createdAt:old?.createdAt??at,updatedAt:at,table}
 }
 if(operation==='source.http.save'||operation==='source.refresh'){
  const current=biId(body.id)?before.sources.find(row=>row.id===body.id):undefined
  if(body.id&&!current||operation==='source.refresh'&&current?.kind!=='http')throw createError({statusCode:404,statusMessage:'bi_source_missing'})
  if(operation==='source.http.save'&&!biName(body.name))throw invalid()
  const config=operation==='source.refresh'?openBiHttp(event,current!.privateConfig!):validateBiHttp(body.config)
  const table=await fetchBiHttp(event,config,signal),at=new Date().toISOString()
  freshSource={id:current?.id??randomUUID(),name:operation==='source.refresh'?current!.name:body.name as string,kind:'http',version:(current?.version??0)+1,owner:current?.owner??user.uid,createdAt:current?.createdAt??at,updatedAt:at,table,privateConfig:operation==='source.refresh'?current!.privateConfig!:sealBiHttp(event,config),endpointHost:new URL(config.url).hostname,...(current?.sync?{sync:{...current.sync,lastRun:at,lastError:undefined,nextAt:new Date(Date.now()+current.sync.minutes*60000).toISOString()}}:{})}
 }
 const result=await mutateBiState(event,Number(body.expectedVersion),operation,async state=>{
  if(signal?.aborted)throw createError({statusCode:503,statusMessage:'bi_source_sync_cancelled'})
  // Reauthorize under the shared write queue after probes, including a concurrent policy change.
  user=await biPrincipal(event);authorize()
  if(operation==='folder.save'){
   if(!biName(body.name,60)||body.id!==undefined&&!biId(body.id))throw invalid()
   const old=state.folders.find(row=>row.id===body.id);if(body.id&&!old)throw createError({statusCode:404,statusMessage:'bi_folder_missing'})
   if(!old&&state.folders.length>=20||state.folders.some(row=>row.id!==body.id&&row.name===body.name))throw createError({statusCode:409,statusMessage:'bi_name_or_limit'})
   const folder={id:old?.id??randomUUID(),name:body.name,owner:old?.owner??user.uid};state.folders=old?state.folders.map(row=>row.id===old.id?folder:row):[...state.folders,folder];return {id:folder.id}
  }
  if(operation==='folder.delete'){
   if(!biId(body.id)||!state.folders.some(row=>row.id===body.id))throw invalid()
   if((await allBiContent(event)).some(row=>row.folder===body.id))throw createError({statusCode:409,statusMessage:'bi_folder_not_empty'})
   state.folders=state.folders.filter(row=>row.id!==body.id);for(const member of state.policy.members)member.folders=member.folders.filter(id=>id!==body.id);state.policy.revision++;return {ok:true}
  }
  if(operation==='metadata.save'){
   const {kind,id}=target(body);await biDefinition(event,kind,id);const all=await allBiContent(event),item=all.find(row=>row.kind===kind&&row.id===id)!
   if(!biContentAllowed(user,item,true))throw createError({statusCode:403,statusMessage:'bi_content_denied'})
   if(body.folder!==null&&!state.folders.some(folder=>folder.id===body.folder)||!Array.isArray(body.tags)||body.tags.length>6||body.tags.some(tag=>!biName(tag,32)))throw invalid()
   if(user.role!=='owner'&&!user.member?.folders.includes(body.folder===null?'unfiled':String(body.folder)))throw createError({statusCode:403,statusMessage:'bi_content_denied'})
   const owner=body.owner===undefined?item.owner??user.uid:Number(body.owner);if(!Number.isSafeInteger(owner)||owner<0||owner>2147483647||user.role!=='owner'&&owner!==user.uid)throw invalid()
   const meta={kind,id,folder:body.folder as string|null,tags:[...new Set(body.tags)] as string[],owner,updatedAt:new Date().toISOString()};state.metadata=[...state.metadata.filter(row=>row.kind!==kind||row.id!==id),meta];state.policy.revision++;return {ok:true}
  }
  if(freshSource){if(!state.sources.some(row=>row.id===freshSource!.id)&&state.sources.length>=10||state.sources.some(row=>row.id!==freshSource!.id&&row.name===freshSource!.name))throw createError({statusCode:409,statusMessage:'bi_name_or_limit'});state.sources=[...state.sources.filter(row=>row.id!==freshSource!.id),freshSource];return {id:freshSource.id}}
  if(operation==='source.sync'){
   if(!biId(body.id)||typeof body.enabled!=='boolean'||!Number.isInteger(body.minutes)||Number(body.minutes)<15||Number(body.minutes)>1440)throw invalid()
   const source=state.sources.find(row=>row.id===body.id&&row.kind==='http');if(!source)throw invalid()
   source.owner=user.uid;source.sync={enabled:body.enabled,minutes:Number(body.minutes),nextAt:new Date(Date.now()+Number(body.minutes)*60000).toISOString()};return {ok:true}
  }
  if(operation==='source.schema'){
   if(!biId(body.id))throw invalid();const source=state.sources.find(row=>row.id===body.id);if(!source)throw invalid();try{source.table=typeBiSource(source.table,body.types)}catch{throw createError({statusCode:400,statusMessage:'bi_source_shape'})}source.version++;source.updatedAt=new Date().toISOString();state.policy.revision++;return {ok:true}
  }
  if(operation==='source.delete'){
   if(!biId(body.id)||!state.sources.some(row=>row.id===body.id))throw invalid()
   if(state.models.some(model=>model.spec.inputs.some(input=>input.sourceId===body.id)))throw createError({statusCode:409,statusMessage:'bi_source_in_use'})
   state.sources=state.sources.filter(row=>row.id!==body.id);return {ok:true}
  }
  if(operation==='model.save'){
   const spec=parseBiModel(body.spec);if(!spec||!biName(body.name)||body.id!==undefined&&!biId(body.id))throw invalid()
   const old=state.models.find(row=>row.id===body.id);if(body.id&&!old)throw createError({statusCode:404,statusMessage:'bi_content_missing'})
   if(old)await authorizeBiContent(event,'model',old.id,true,user)
   if(!old&&state.models.length>=20||state.models.some(row=>row.id!==body.id&&row.name===body.name))throw createError({statusCode:409,statusMessage:'bi_name_or_limit'})
   for(const input of spec.inputs){if(input.kind==='source'&&!state.sources.some(source=>source.id===input.sourceId))throw createError({statusCode:400,statusMessage:'bi_source_missing'});if(input.kind==='sql')requireBiRole(user,'owner')}
   const at=new Date().toISOString(),model:BiModel={id:old?.id??randomUUID(),name:body.name,spec,owner:old?.owner??user.uid,createdAt:old?.createdAt??at,updatedAt:at,version:(old?.version??0)+1,history:old?[...old.history,{version:old.version,name:old.name,spec:old.spec,updatedAt:old.updatedAt}].slice(-20):[]}
   state.models=old?state.models.map(row=>row.id===model.id?model:row):[...state.models,model]
   if(!old){const folder=user.role==='owner'||user.member?.folders.includes('unfiled')?null:user.member?.folders[0];if(folder===undefined)throw createError({statusCode:403,statusMessage:'bi_content_denied'});state.metadata.push({kind:'model',id:model.id,folder,tags:[],owner:user.uid,updatedAt:at})}
   return {id:model.id,version:model.version}
  }
  if(operation==='model.delete'){
   if(!biId(body.id))throw invalid();await authorizeBiContent(event,'model',body.id,true,user);if(!state.models.some(row=>row.id===body.id))throw createError({statusCode:404,statusMessage:'bi_content_missing'});state.models=state.models.filter(row=>row.id!==body.id);state.metadata=state.metadata.filter(row=>row.kind!=='model'||row.id!==body.id);return {ok:true}
  }
  if(operation==='policy.save'){
   const policy=parseBiPolicy(body.policy);if(!policy||policy.enabled&&!policy.members.some(member=>member.uid===user.uid&&member.role==='owner')||policy.members.some(member=>member.folders.some(folder=>folder!=='unfiled'&&!state.folders.some(row=>row.id===folder))))throw invalid()
   policy.revision=state.policy.revision+1;state.policy=policy;return {ok:true}
  }
  if(operation==='share.create'){
   const {kind,id}=target(body),definition=await biDefinition(event,kind,id);await authorizeBiContent(event,kind,id,false,user)
   const hours=Number(body.hours),origins=body.origins;if(!Number.isInteger(hours)||hours<1||hours>168||!Array.isArray(origins)||origins.length>5||origins.some(origin=>{try{const url=new URL(String(origin));return url.protocol!=='https:'||url.origin!==origin}catch{return true}}))throw invalid()
   state.shares=state.shares.filter(row=>!row.revoked&&Date.parse(row.expiresAt)>Date.now());if(state.shares.length>=50)throw createError({statusCode:409,statusMessage:'bi_name_or_limit'})
   const external=body.external===true
   if(external&&(process.env.NUXT_BI_EXTERNAL_EMBED!=='true'||body.confirmExternal!==true||hours>1||!origins.length))throw createError({statusCode:403,statusMessage:'bi_external_embed_disabled'})
   if(external){const approved=(process.env.NUXT_BI_EMBED_ALLOWED_ORIGINS??'').split(',').map(value=>value.trim()).filter(Boolean);if(!origins.every(origin=>approved.includes(String(origin))))throw createError({statusCode:403,statusMessage:'bi_embed_origin_denied'})}
   const token=randomBytes(32).toString('base64url'),share={id:randomUUID(),hash:createHash('sha256').update(token).digest('hex'),kind,contentId:id,contentVersion:definition.version??1,contentHash:await biContentFingerprint(event,kind,id),owner:user.uid,expiresAt:new Date(Date.now()+hours*3600000).toISOString(),origins:[...new Set(origins)] as string[],createdAt:new Date().toISOString(),revoked:false,...(external?{mode:'external' as const,boundScope:user.scope}:{mode:'admin' as const})};state.shares.push(share);return {id:share.id,token,expiresAt:share.expiresAt}
  }
  if(operation==='share.revoke'){if(!biId(body.id)||!state.shares.some(row=>row.id===body.id))throw invalid();state.shares=state.shares.map(row=>row.id===body.id?{...row,revoked:true}:row);return {ok:true}}
  if(operation==='subscription.save'){
   const {kind,id}=target(body);await authorizeBiContent(event,kind,id,false,user);await biDefinition(event,kind,id)
   if(!['daily','weekly'].includes(String(body.frequency))||!Number.isInteger(body.hour)||Number(body.hour)<0||Number(body.hour)>23||typeof body.enabled!=='boolean')throw invalid()
   const emailTo=body.emailTo===undefined?undefined:Array.isArray(body.emailTo)&&body.emailTo.length===0?[]:biMailTargets(body.emailTo)
   if(emailTo?.length&&!biMailReady())throw createError({statusCode:503,statusMessage:'bi_mail_not_configured'})
   const old=state.subscriptions.find(row=>row.id===body.subscriptionId);if(body.subscriptionId&&!old)throw createError({statusCode:404,statusMessage:'bi_subscription_missing'});if(!old&&state.subscriptions.length>=20)throw createError({statusCode:409,statusMessage:'bi_name_or_limit'})
   const timeZone=body.timeZone===undefined?old?.timeZone:body.timeZone
   if(timeZone!==undefined&&!['UTC','Asia/Tehran'].includes(String(timeZone)))throw invalid()
   const clock={frequency:body.frequency as 'daily'|'weekly',hour:Number(body.hour),...(timeZone?{timeZone:timeZone as BiSubscriptionZone}:{})},nextAt=nextSubscriptionAt(clock)
   const subscription={id:old?.id??randomUUID(),kind,contentId:id,owner:old?.owner??user.uid,...clock,enabled:body.enabled,nextAt,...(emailTo===undefined?(old?.emailTo?{emailTo:old.emailTo}:{}):{emailTo})};state.subscriptions=[...state.subscriptions.filter(row=>row.id!==subscription.id),subscription];return {id:subscription.id}
  }
  if(operation==='subscription.delete'){if(!biId(body.id)||!state.subscriptions.some(row=>row.id===body.id))throw invalid();state.subscriptions=state.subscriptions.filter(row=>row.id!==body.id);return {ok:true}}
  if(operation==='inbox.read'){if(!biId(body.id))throw invalid();state.inbox=state.inbox.map(row=>row.id===body.id&&row.owner===user.uid?{...row,read:true}:row);return {ok:true}}
  throw invalid()
 })
 clearBiCache();if(['policy.save','metadata.save','folder.delete','source.schema','share.revoke','subscription.save','subscription.delete'].includes(operation))notifyBiPolicyChange();return result
}
