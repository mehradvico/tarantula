import {biField,biId,biName,biObject,biKinds,emptyBiWorkspace,type BiWorkspace,type BiPolicy,type BiRule} from './types.ts'
import {parseBiFilters,parseBiModel} from './model.ts'
import {validateBiTable} from './sources.ts'
const at=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value))
const uid=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=2147483647
const sources=['events','product_sales','service_bookings']
export function parseBiPolicy(raw:unknown):BiPolicy|null{
 if(!biObject(raw)||typeof raw.enabled!=='boolean'||!Number.isSafeInteger(raw.revision)||Number(raw.revision)<0||!Array.isArray(raw.members)||raw.members.length>50)return null
 const members:BiPolicy['members']=[]
 for(const item of raw.members){if(!biObject(item)||!uid(item.uid)||members.some(member=>member.uid===item.uid)||!['owner','analyst','viewer'].includes(String(item.role))||!Array.isArray(item.folders)||item.folders.length>20||item.folders.some(folder=>folder!=='unfiled'&&!biId(folder))||!Array.isArray(item.rules)||item.rules.length>15)return null
  const rules:BiRule[]=[]
  for(const rule of item.rules){if(!biObject(rule)||typeof rule.source!=='string'||!sources.includes(rule.source)&&!/^source:[A-Za-z0-9_-]{1,80}$/.test(rule.source)||rules.some(row=>row.source===rule.source)||!Array.isArray(rule.columns)||!rule.columns.length||rule.columns.length>64||rule.columns.some(column=>!biField(column))||new Set(rule.columns).size!==rule.columns.length)return null
   const filters=parseBiFilters(rule.filters,3);if(!filters)return null
   if(sources.includes(rule.source)&&filters.some(filter=>['events','users','sessions','page_views','orders','units','bookings'].includes(filter.field)))return null
   rules.push({source:rule.source,columns:[...rule.columns] as string[],filters})
  }
  members.push({uid:item.uid as number,role:item.role as BiPolicy['members'][number]['role'],folders:[...item.folders] as string[],rules})
 }
 if(raw.enabled&&!members.some(member=>member.role==='owner'))return null
 return {enabled:raw.enabled,revision:Number(raw.revision),members}
}
export function validBiWorkspace(raw:unknown):raw is BiWorkspace{
 if(!biObject(raw)||!Number.isSafeInteger(raw.version)||Number(raw.version)<0||!parseBiPolicy(raw.policy))return false
 const limits={folders:20,metadata:160,models:20,sources:10,shares:50,subscriptions:20,inbox:100} as const
 for(const [key,max] of Object.entries(limits))if(!Array.isArray(raw[key])||(raw[key] as unknown[]).length>max)return false
 const state=raw as unknown as BiWorkspace
 for(const key of ['shares','subscriptions','inbox'] as const)if(new Set(state[key].map(row=>row?.id)).size!==state[key].length)return false
 if(state.folders.some(row=>!row||!biId(row.id)||!biName(row.name,60)||!uid(row.owner))||new Set(state.folders.map(row=>row.id)).size!==state.folders.length)return false
 if(state.metadata.some(row=>!row||!biKinds.includes(row.kind)||!biId(row.id)||row.folder!==null&&!state.folders.some(folder=>folder.id===row.folder)||!uid(row.owner)||!at(row.updatedAt)||!Array.isArray(row.tags)||row.tags.length>6||row.tags.some(tag=>!biName(tag,32)))||new Set(state.metadata.map(row=>row.kind+':'+row.id)).size!==state.metadata.length)return false
 if(state.models.some(row=>!row||!biId(row.id)||!biName(row.name)||!uid(row.owner)||!Number.isSafeInteger(row.version)||row.version<1||!at(row.createdAt)||!at(row.updatedAt)||!parseBiModel(row.spec)||!Array.isArray(row.history)||row.history.length>20||row.history.some((revision,index)=>!biName(revision.name)||revision.version!==row.version-row.history.length+index||!at(revision.updatedAt)||!parseBiModel(revision.spec)))||new Set(state.models.map(row=>row.id)).size!==state.models.length)return false
 if(state.sources.some(row=>!row||!biId(row.id)||!biName(row.name)||!uid(row.owner)||!['table','http'].includes(row.kind)||!Number.isSafeInteger(row.version)||row.version<1||!at(row.createdAt)||!at(row.updatedAt)||!validateBiTable(row.table)||(row.kind==='http'&&(typeof row.privateConfig!=='string'||row.privateConfig.length>16384||typeof row.endpointHost!=='string'||row.endpointHost.length>255)))||new Set(state.sources.map(row=>row.id)).size!==state.sources.length)return false
 if(state.sources.some(row=>row.sync!==undefined&&(row.kind!=='http'||!row.sync||typeof row.sync.enabled!=='boolean'||!Number.isInteger(row.sync.minutes)||row.sync.minutes<15||row.sync.minutes>1440||!at(row.sync.nextAt)||row.sync.lastRun!==undefined&&!at(row.sync.lastRun)||row.sync.lastError!==undefined&&(typeof row.sync.lastError!=='string'||row.sync.lastError.length>80))))return false
 if(state.shares.some(row=>!row||!biId(row.id)||!biKinds.includes(row.kind)||!biId(row.contentId)||!uid(row.owner)||!Number.isSafeInteger(row.contentVersion)||row.contentVersion<1||typeof row.contentHash!=='string'||!/^[a-f0-9]{64}$/.test(row.contentHash)||typeof row.hash!=='string'||!/^[a-f0-9]{64}$/.test(row.hash)||!at(row.expiresAt)||!at(row.createdAt)||typeof row.revoked!=='boolean'||!Array.isArray(row.origins)||row.origins.length>5||row.origins.some(origin=>{try{const url=new URL(origin);return url.protocol!=='https:'||url.origin!==origin}catch{return true}})))return false
 if(state.shares.some(row=>row.mode!==undefined&&!['admin','external'].includes(row.mode)||row.mode==='external'&&(!row.origins.length||typeof row.boundScope!=='string'||!/^[a-f0-9]{64}$/.test(row.boundScope)||Date.parse(row.expiresAt)-Date.parse(row.createdAt)>3600000)))return false
 if(state.subscriptions.some(row=>!row||!biId(row.id)||!biKinds.includes(row.kind)||!biId(row.contentId)||!uid(row.owner)||!['daily','weekly'].includes(row.frequency)||typeof row.enabled!=='boolean'||!Number.isInteger(row.hour)||row.hour<0||row.hour>23||!at(row.nextAt)))return false
 if(state.subscriptions.some(row=>row.emailTo!==undefined&&(!Array.isArray(row.emailTo)||row.emailTo.length>5||row.emailTo.some(value=>typeof value!=='string'||value.length>254||/[\x00-\x20\x7f]/.test(value)))))return false
 if(state.subscriptions.some(row=>row.timeZone!==undefined&&!['UTC','Asia/Tehran'].includes(row.timeZone)))return false
 if(state.inbox.some(row=>row.email!==undefined&&(!row.email||!Array.isArray(row.email.to)||!row.email.to.length||row.email.to.length>5||row.email.to.some(value=>typeof value!=='string'||value.length>254||/[\x00-\x20\x7f]/.test(value))||!['pending','sending','accepted','failed','unknown','blocked'].includes(row.email.status)||!/^[a-f0-9]{64}$/.test(row.email.fingerprint))))return false
 if(state.inbox.some(row=>!row||!biId(row.id)||!biId(row.subscriptionId)||!uid(row.owner)||!at(row.createdAt)||typeof row.title!=='string'||row.title.length>200||typeof row.read!=='boolean'||typeof row.scope!=='string'||!/^[a-f0-9]{64}$/.test(row.scope)||!Number.isSafeInteger(row.contentVersion)||row.contentVersion<1||!Number.isInteger(row.rows)||row.rows<0||typeof row.truncated!=='boolean'||!validateBiTable(row.preview)||row.preview.rows.length>10))return false
 return true
}
export function readBiWorkspaceRows(rows:unknown[]):BiWorkspace{
 if(!rows.length)return emptyBiWorkspace()
 if(rows.length!==1||!validBiWorkspace(rows[0]))throw Error('bi_workspace_invalid')
 return rows[0]
}
