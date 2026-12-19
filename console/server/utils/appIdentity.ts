import type {H3Event} from 'h3'
import {biPrincipal,requireBiRole} from './biAccess.ts'
import {biActorUid} from './biState.ts'
import {holdBiWork} from './biWork.ts'
import type {AppAuthState,AppAuthChange,AppAuthUser,AppAuthAudit} from '../../shared/platform/auth.ts'
function object(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value)}
export async function appIdentityOwner(event:H3Event){requireBiRole(await biPrincipal(event),'owner');setHeader(event,'Cache-Control','no-store');setHeader(event,'Pragma','no-cache')}
function isUser(value:unknown):value is AppAuthUser{return object(value)&&typeof value.id==='string'&&value.id.length<=36&&(typeof value.email==='string'||value.email===null)&&typeof value.displayName==='string'&&typeof value.version==='string'&&typeof value.disabled==='boolean'&&typeof value.emailVerified==='boolean'&&typeof value.twoFactorEnabled==='boolean'&&typeof value.createdAt==='string'&&typeof value.updatedAt==='string'&&(value.lockoutEnd===null||typeof value.lockoutEnd==='string')}
async function upstream(event:H3Event,path:string,body?:AppAuthChange):Promise<unknown>{
 const config=useRuntimeConfig(event),key=String(config.appAuthAdminKey),base=new URL(String(config.apiBase))
 if(key.length<32||key.length>256||key===String(config.readKey)||key===String(config.public.writeKey))throw createError({statusCode:503,statusMessage:'app_auth_admin_key_missing'})
 if(base.username||base.password||!['http:','https:'].includes(base.protocol))throw createError({statusCode:503,statusMessage:'app_auth_configuration_invalid'})
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000),abort=()=>controller.abort();timer.unref?.();event.node.res.once('close',abort)
 try{
  const response=await fetch(new URL('/v1/app/admin/'+path,base),{method:body?'POST':'GET',headers:{'X-Tarantula-App-Admin-Key':key,'X-Tarantula-Actor':String(biActorUid(event)),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:controller.signal})
  if(response.status===404){await response.body?.cancel();throw createError({statusCode:502,statusMessage:'app_auth_api_not_loaded'})}
  const reader=response.body?.getReader(),chunks:Uint8Array[]=[];let bytes=0
  if(reader)try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>256*1024){await reader.cancel();throw createError({statusCode:502,statusMessage:'app_auth_invalid_response'})}chunks.push(part.value)}}finally{reader.releaseLock()}
  let result:unknown;try{result=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw createError({statusCode:502,statusMessage:'app_auth_invalid_response'})}
  if(!response.ok){const code=response.status===404?'app_auth_api_not_loaded':response.status===401?'app_auth_admin_key_invalid':response.status===409?'app_auth_version_or_account_conflict':response.status===429?'app_auth_busy':response.status===400?'app_auth_invalid_input':'app_auth_store_unavailable';throw createError({statusCode:[400,409,429,503].includes(response.status)?response.status:502,statusMessage:code})}
  return result
 }catch(error){if((error as {statusCode?:number})?.statusCode)throw error;throw createError({statusCode:503,statusMessage:'app_auth_store_unavailable'})}
 finally{clearTimeout(timer);event.node.res.removeListener('close',abort)}
}
export async function readAppIdentity(event:H3Event):Promise<AppAuthState>{
 await appIdentityOwner(event);const config=useRuntimeConfig(event),release=await holdBiWork(event)
 try{
  if(String(config.appAuthAdminKey).length<32)return {available:false,ready:false,reason:'app_auth_admin_key_missing',projectId:String(config.projectId)}
  const query=getQuery(event),page=Number(query.page??1),search=String(query.search??'').trim();if(!Number.isInteger(page)||page<1||page>100||search.length>100)throw createError({statusCode:400,statusMessage:'app_auth_invalid_input'})
  const status=await upstream(event,'status');if(!object(status)||typeof status.available!=='boolean'||typeof status.ready!=='boolean'||status.projectId!==String(config.projectId)||(status.reason!==null&&typeof status.reason!=='string'))throw createError({statusCode:502,statusMessage:'app_auth_invalid_response'})
  const state:AppAuthState={available:status.available,ready:status.ready,reason:status.reason as string|null,projectId:status.projectId as string};if(!state.ready)return state
  const result=await upstream(event,'users?'+new URLSearchParams({page:String(page),search}));if(!object(result)||!Array.isArray(result.users)||result.users.length>25||!result.users.every(isUser)||typeof result.total!=='number'||result.page!==page||result.pageSize!==25)throw createError({statusCode:502,statusMessage:'app_auth_invalid_response'})
  const audit=await upstream(event,'audit');if(!Array.isArray(audit)||audit.length>100||!audit.every(row=>object(row)&&['id','userId','action','actor','at'].every(key=>typeof row[key]==='string')))throw createError({statusCode:502,statusMessage:'app_auth_invalid_response'})
  return {...state,users:result.users,total:result.total,page,pageSize:25,audit:audit as AppAuthAudit[]}
 }finally{release()}
}
export async function changeAppIdentity(event:H3Event,body:Record<string,unknown>){
 await appIdentityOwner(event)
 const operations=['create','disable','enable','unlock','revoke','confirm-email','reset-password','reset-mfa']
 if(typeof body.operation!=='string'||!operations.includes(body.operation))throw createError({statusCode:400,statusMessage:'app_auth_invalid_input'})
 const change:AppAuthChange={operation:body.operation as AppAuthChange['operation']}
 if(change.operation==='create'){
  if(typeof body.email!=='string'||body.email.length>254||typeof body.displayName!=='string'||body.displayName.length>80||typeof body.emailVerified!=='boolean')throw createError({statusCode:400,statusMessage:'app_auth_invalid_input'})
  change.email=body.email;change.displayName=body.displayName;change.emailVerified=body.emailVerified
 }else{
  if(typeof body.id!=='string'||!body.id||body.id.length>36||typeof body.expectedVersion!=='string'||!body.expectedVersion||body.expectedVersion.length>128)throw createError({statusCode:400,statusMessage:'app_auth_invalid_input'})
  change.id=body.id;change.expectedVersion=body.expectedVersion
 }
 const release=await holdBiWork(event)
 try{const reply=await upstream(event,'users',change);if(!object(reply)||!isUser(reply.user)||(reply.temporaryPassword!==null&&(typeof reply.temporaryPassword!=='string'||reply.temporaryPassword.length>128)))throw createError({statusCode:502,statusMessage:'app_auth_invalid_response'});return reply as unknown as {user:AppAuthUser;temporaryPassword:string|null}}
 finally{release()}
}
