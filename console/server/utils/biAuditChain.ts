import {createHash,createHmac,randomUUID,timingSafeEqual} from 'node:crypto'
import {basename} from 'node:path'
export interface DefinitionAudit{key:string;uid:number;action:string}
export interface BiAuditRecord{id:string;at:string;uid:number;action:string;scope:string;before:string;after:string;previous:string;hash:string}
export const auditSlot=(project:string)=>'!bi-audit:'+project
export const definitionHash=(rows:unknown[])=>createHash('sha256').update(JSON.stringify(rows)).digest('hex')
function mac(key:string,project:string,record:Omit<BiAuditRecord,'hash'>){return createHmac('sha256',key).update('tarantula-bi-audit-v1\0'+project+'\0'+JSON.stringify(record)).digest('hex')}
export function verifyDefinitionAudit(file:string,project:string,rows:unknown[],records:unknown[],key:string):BiAuditRecord[]{
 if(key.length<32||records.length>1000)throw Error('bi_audit_integrity')
 let previous:string|undefined,after:string|undefined
 for(const raw of records){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('bi_audit_integrity')
  const record=raw as BiAuditRecord
  if(typeof record.id!=='string'||!/^[a-f0-9-]{36}$/.test(record.id)||typeof record.at!=='string'||!Number.isFinite(Date.parse(record.at))||!Number.isSafeInteger(record.uid)||record.uid<0||typeof record.action!=='string'||record.action.length>100||record.scope!==basename(file)||![record.before,record.after,record.previous,record.hash].every(value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value))||previous!==undefined&&(record.previous!==previous||record.before!==after))throw Error('bi_audit_integrity')
  const expected=mac(key,project,{id:record.id,at:record.at,uid:record.uid,action:record.action,scope:record.scope,before:record.before,after:record.after,previous:record.previous})
  if(!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(record.hash,'hex')))throw Error('bi_audit_integrity')
  previous=record.hash;after=record.after
 }
 if(records.length&&after!==definitionHash(rows))throw Error('bi_audit_integrity')
 return records as BiAuditRecord[]
}
export function appendDefinitionAudit(file:string,project:string,records:BiAuditRecord[],before:string,rows:unknown[],context:DefinitionAudit):BiAuditRecord[]{
 if(context.key.length<32||!Number.isSafeInteger(context.uid)||context.uid<0||!context.action||context.action.length>100)throw Error('bi_audit_unavailable')
 const record:Omit<BiAuditRecord,'hash'>={id:randomUUID(),at:new Date().toISOString(),uid:context.uid,action:context.action,scope:basename(file),before,after:definitionHash(rows),previous:records.at(-1)?.hash??'0'.repeat(64)}
 return [...records,{...record,hash:mac(context.key,project,record)}].slice(-1000)
}
