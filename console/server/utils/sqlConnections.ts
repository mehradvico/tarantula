import {createCipheriv,createDecipheriv,hkdfSync,randomBytes,randomUUID} from 'node:crypto'
import {resolve} from 'node:path'
import type {H3Event} from 'h3'
import {parseSqlConnectionInput,sqlConnectionId,type SqlConnectionInput,type SqlConnectionMeta,type SqlPrivateSource} from '../../shared/reports/sql.ts'
import {readBiDefinitions,updateBiOwnerDefinitions as updateBiDefinitions} from './biDefinitions.ts'
import {fetchSqlSchema} from './sqlSource.ts'
interface StoredConnection {id:string;name:string;schemas:string[];version:number;cipher:string;createdAt:string;updatedAt:string}
function key(secret:string,project:string){if(secret.length<32||secret.length>1024||!project||project.length>128)throw createError({statusCode:503,statusMessage:'sql_connection_secret_unavailable'});return Buffer.from(hkdfSync('sha256',secret,'tarantula.connector.v1',project,32))}
const aad=(project:string)=>Buffer.from(JSON.stringify(['tarantula.connector',1,project]))
export function sealSqlConnection(secret:string,project:string,text:string):string{
 const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(secret,project),nonce);cipher.setAAD(aad(project));const encrypted=Buffer.concat([cipher.update(text,'utf8'),cipher.final()]);return ['v1',nonce.toString('base64url'),cipher.getAuthTag().toString('base64url'),encrypted.toString('base64url')].join('.')
}
export function openSqlConnection(secret:string,project:string,text:string):string{
 try{
  const parts=text.split('.');if(parts.length!==4||parts[0]!=='v1'||parts[1]!.length!==16||parts[2]!.length!==22||!parts.slice(1).every(part=>/^[A-Za-z0-9_-]+$/.test(part)&&Buffer.from(part,'base64url').toString('base64url')===part))throw Error('invalid')
  const decipher=createDecipheriv('aes-256-gcm',key(secret,project),Buffer.from(parts[1]!,'base64url'));decipher.setAAD(aad(project));decipher.setAuthTag(Buffer.from(parts[2]!,'base64url'))
  const value=Buffer.concat([decipher.update(Buffer.from(parts[3]!,'base64url')),decipher.final()]).toString('utf8');if(!value||value.length>4096)throw Error('invalid');return value
 }catch{throw createError({statusCode:503,statusMessage:'sql_connection_secret_unavailable'})}
}
function location(event:H3Event){const config=useRuntimeConfig(event),project=String(config.projectId??''),path=String(config.connectionsFile??'');if(!project||!path)throw createError({statusCode:503,statusMessage:'sql_connections_unavailable'});return {project,file:resolve(path)}}
function secret(event:H3Event){const config=useRuntimeConfig(event);return String(config.connectorSecret||config.sessionSecret||'')}
function validate(rows:StoredConnection[]):StoredConnection[]{
 if(rows.length>20||new Set(rows.map(row=>row?.id)).size!==rows.length||new Set(rows.map(row=>row?.name?.toLowerCase())).size!==rows.length||rows.some(row=>!row||!sqlConnectionId(row.id)||row.id==='pastil'||!parseSqlConnectionInput({name:row.name,connectionString:'',schemas:row.schemas})||!Number.isSafeInteger(row.version)||row.version<1||typeof row.cipher!=='string'||row.cipher.length>22080||!/^v1[.][A-Za-z0-9_-]{16}[.][A-Za-z0-9_-]{22}[.][A-Za-z0-9_-]+$/.test(row.cipher)||typeof row.createdAt!=='string'||!Number.isFinite(Date.parse(row.createdAt))||typeof row.updatedAt!=='string'||!Number.isFinite(Date.parse(row.updatedAt))))throw createError({statusCode:503,statusMessage:'sql_connections_unavailable'})
 return rows
}
async function all(event:H3Event){const {file,project}=location(event);try{return validate(await readBiDefinitions<StoredConnection>(event,file,project))}catch{throw createError({statusCode:503,statusMessage:'sql_connections_unavailable'})}}
const metadata=(row:StoredConnection):SqlConnectionMeta=>({id:row.id,name:row.name,schemas:[...row.schemas],version:row.version,hasCredential:true,builtin:false,createdAt:row.createdAt,updatedAt:row.updatedAt})
export async function listSqlConnections(event:H3Event):Promise<SqlConnectionMeta[]>{
 const {project}=location(event),rows=(await all(event)).map(metadata)
 return project==='pastil'?[{id:'pastil',name:'پاستیل؛ اتصال فقط‌خواندنی',schemas:['tarantula'],version:0,hasCredential:false,builtin:true,createdAt:'1970-01-01T00:00:00Z',updatedAt:'1970-01-01T00:00:00Z'},...rows]:rows
}
export async function resolveSqlConnection(event:H3Event,id:string):Promise<SqlPrivateSource|null>{
 const {project}=location(event)
 if(id==='pastil'){if(project!=='pastil')throw createError({statusCode:403,statusMessage:'project_not_supported'});return null}
 if(!sqlConnectionId(id))throw createError({statusCode:400,statusMessage:'invalid_sql_connection'})
 const row=(await all(event)).find(row=>row.id===id);if(!row)throw createError({statusCode:404,statusMessage:'sql_connection_missing'})
 return {connectionString:openSqlConnection(secret(event),project,row.cipher),schemas:[...row.schemas]}
}
export async function saveSqlConnection(event:H3Event,id:string|null,raw:SqlConnectionInput,expectedVersion:number,probe=fetchSqlSchema):Promise<SqlConnectionMeta>{
 const input=parseSqlConnectionInput(raw),{file,project}=location(event)
 if(!input||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||(id!==null&&!sqlConnectionId(id)))throw createError({statusCode:400,statusMessage:'invalid_sql_connection'})
 if(id==='pastil')throw createError({statusCode:403,statusMessage:'sql_connection_builtin'})
 const old=id?(await all(event)).find(row=>row.id===id):undefined
 if(id&&!old)throw createError({statusCode:404,statusMessage:'sql_connection_missing'})
 if((old?.version??0)!==expectedVersion)throw createError({statusCode:409,statusMessage:'sql_connection_conflict'})
 const connectionString=input.connectionString||(old?openSqlConnection(secret(event),project,old.cipher):'')
 if(!connectionString)throw createError({statusCode:400,statusMessage:'invalid_sql_connection'})
 // Probe outside the write queue. The same rule/version is checked again after network work.
 await probe(event,{connectionString,schemas:input.schemas})
 return updateBiDefinitions<StoredConnection,SqlConnectionMeta>(event,file,project,rows=>{
  rows=validate(rows);const current=rows.find(row=>row.id===id)
  if(id&&!current)throw createError({statusCode:404,statusMessage:'sql_connection_missing'})
  if((current?.version??0)!==expectedVersion)throw createError({statusCode:409,statusMessage:'sql_connection_conflict'})
  if((!current&&rows.length>=20)||rows.some(row=>row.id!==id&&row.name.toLowerCase()===input.name.toLowerCase()))throw createError({statusCode:409,statusMessage:'sql_connection_limit_or_name'})
  const at=new Date().toISOString(),saved:StoredConnection={id:current?.id??randomUUID(),name:input.name,schemas:[...input.schemas],version:(current?.version??0)+1,cipher:sealSqlConnection(secret(event),project,connectionString),createdAt:current?.createdAt??at,updatedAt:at}
  return {rows:current?rows.map(row=>row.id===saved.id?saved:row):[...rows,saved],result:metadata(saved)}
 })
}
export function deleteSqlConnection(event:H3Event,id:string,expectedVersion:number){
 const {file,project}=location(event);if(id==='pastil')throw createError({statusCode:403,statusMessage:'sql_connection_builtin'})
 return updateBiDefinitions<StoredConnection,{ok:true}>(event,file,project,rows=>{
  rows=validate(rows);const current=rows.find(row=>row.id===id);if(!current)throw createError({statusCode:404,statusMessage:'sql_connection_missing'})
  if(!Number.isSafeInteger(expectedVersion)||current.version!==expectedVersion)throw createError({statusCode:409,statusMessage:'sql_connection_conflict'})
  return {rows:rows.filter(row=>row.id!==id),result:{ok:true}}
 })
}
