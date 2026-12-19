import {dirname,resolve} from 'node:path'
import type {H3Event} from 'h3'
import {readDefinitionAudit,updateDefinitions} from './projectDefinitions.ts'
import {biActorUid,biAuditKey} from './biState.ts'
import {biPrincipal,requireBiRole} from './biAccess.ts'
export async function recordBiRead(event:H3Event,action:string){
 const key=biAuditKey(event);if(key.length<32)return
 const config=useRuntimeConfig(event),file=resolve(dirname(String(config.reportsFile)),'bi-access-audit.json')
 await updateDefinitions<never,void>(file,String(config.projectId),()=>({rows:[],result:undefined}),{key,uid:biActorUid(event),action:action.slice(0,100)})
}
export async function listBiAudit(event:H3Event){
 requireBiRole(await biPrincipal(event),'owner');const config=useRuntimeConfig(event),key=biAuditKey(event),project=String(config.projectId)
 if(key.length<32)throw createError({statusCode:503,statusMessage:'bi_audit_unavailable'})
 const base=dirname(String(config.reportsFile)),files=[config.reportsFile,config.dashboardsFile,config.sqlQueriesFile,config.connectionsFile,resolve(base,'bi-workspace.json'),resolve(base,'marketing-workspace.json'),resolve(base,'marketing-reports.json'),resolve(base,'marketing-alerts.json'),resolve(base,'bi-access-audit.json'),resolve(dirname(String(config.growthFile)),'experiments.json'),resolve(dirname(String(config.growthFile)),'messages.json'),resolve(dirname(String(config.growthFile)),'push.json'),config.growthFile,config.alertsFile].filter(Boolean)
 const entries=[]
 for(const file of files){try{entries.push(...await readDefinitionAudit(resolve(String(file)),project,key))}catch{throw createError({statusCode:503,statusMessage:'bi_audit_integrity'})}}
 return entries.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,200)
}
