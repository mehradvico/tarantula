import {randomUUID} from 'node:crypto'
import {mkdir,rename,writeFile,unlink} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {dirname} from 'node:path'
import {appendDefinitionAudit,auditSlot,definitionHash,verifyDefinitionAudit,type DefinitionAudit,type BiAuditRecord} from './biAuditChain.ts'

// One process owns these bounded files. Definitions and their audit commit in the same atomic rename.
let queue:Promise<void>=Promise.resolve()
const MAX_BYTES=4*1024*1024
class DefinitionFailure extends Error{
 readonly statusCode:number;readonly statusMessage:string
 constructor(statusCode:number,statusMessage:string){super(statusMessage);this.statusCode=statusCode;this.statusMessage=statusMessage}
}
async function boundedFile(file:string){
 const chunks:Buffer[]=[];let bytes=0
 for await(const chunk of createReadStream(file,{highWaterMark:65536})){const buffer=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);bytes+=buffer.length;if(bytes>MAX_BYTES)throw new DefinitionFailure(503,'definitions_file_unavailable');chunks.push(buffer)}
 return Buffer.concat(chunks,bytes).toString('utf8')
}
async function read<T>(file:string):Promise<Record<string,T[]>>{
 try{const value:unknown=JSON.parse(await boundedFile(file));if(!value||typeof value!=='object'||Array.isArray(value)||Object.values(value).some(rows=>!Array.isArray(rows)))throw new DefinitionFailure(503,'definitions_file_unavailable');return value as Record<string,T[]>}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return Object.create(null);throw error}
}
function projectRows<T>(data:Record<string,T[]>,project:string):T[]{if(project.startsWith('!bi-audit:'))throw new DefinitionFailure(503,'definitions_file_unavailable');return Object.hasOwn(data,project)?data[project]!:[]}
function auditRows<T>(data:Record<string,T[]>,file:string,project:string,rows:T[],context?:{key:string;required?:boolean}):BiAuditRecord[]{
 const entries=Object.hasOwn(data,auditSlot(project))?data[auditSlot(project)]!:[]
 if(!context)return entries as unknown as BiAuditRecord[]
 if(context.required&&rows.length&&!entries.length)throw new DefinitionFailure(503,'bi_audit_integrity')
 try{return verifyDefinitionAudit(file,project,rows,entries,context.key)}catch{throw new DefinitionFailure(503,'bi_audit_integrity')}
}
export async function readDefinitions<T>(file:string,project:string,audit?:{key:string;required?:boolean}):Promise<T[]>{
 const data=await read<T>(file),rows=projectRows(data,project);auditRows(data,file,project,rows,audit);return rows
}
export async function readDefinitionAudit(file:string,project:string,key:string):Promise<BiAuditRecord[]>{const data=await read<unknown>(file),rows=projectRows(data,project);return auditRows(data,file,project,rows,{key})}
export function updateDefinitions<T,R>(file:string,project:string,action:(rows:T[])=>{rows:T[];result:R}|Promise<{rows:T[];result:R}>,audit?:DefinitionAudit):Promise<R>{
 const task=queue.then(async()=>{
  const data=await read<T>(file),rows=projectRows(data,project),entries=auditRows(data,file,project,rows,audit)
  if(entries.length&&!audit)throw new DefinitionFailure(503,'bi_audit_required')
  const before=definitionHash(rows),next=await action(rows)
  Object.defineProperty(data,project,{value:next.rows,enumerable:true,configurable:true,writable:true})
  if(audit){const records=appendDefinitionAudit(file,project,entries,before,next.rows,audit);Object.defineProperty(data,auditSlot(project),{value:records,enumerable:true,configurable:true,writable:true})}
  const serialized=JSON.stringify(data);if(Buffer.byteLength(serialized,'utf8')>MAX_BYTES)throw new DefinitionFailure(413,'definition_quota_exceeded')
  await mkdir(dirname(file),{recursive:true,mode:0o700});const temporary=file+'.'+randomUUID()+'.tmp'
  try{await writeFile(temporary,serialized,{encoding:'utf8',mode:0o600});await rename(temporary,file)}catch(error){await unlink(temporary).catch(()=>{});throw error}
  return next.result
 })
 queue=task.then(()=>undefined,()=>undefined);return task
}
