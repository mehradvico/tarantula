import {readBiOptions} from '../../utils/biOptions.ts'
import {holdBiWork} from '../../utils/biWork.ts'
import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {biId,biKinds,biObject,type BiKind} from '../../../shared/bi/types.ts'
import {executeBiContent,previewBiModel,drillBiTable} from '../../utils/biExecution.ts'
import {biPrincipal,requireBiRole,authorizeBiContent} from '../../utils/biAccess.ts'
import {biDefinition} from '../../utils/biContent.ts'
import {recordBiRead} from '../../utils/biReadAudit.ts'
export default defineEventHandler(async event=>{
 const release=await holdBiWork(event);try{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readSqlBody(event,64*1024)
 if(!biObject(body))throw createError({statusCode:400,statusMessage:'bi_invalid_content'})
 if(body.operation==='preview'){requireBiRole(await biPrincipal(event),'analyst');return previewBiModel(event,body.spec as Parameters<typeof previewBiModel>[1])}
 if(body.operation==='drill'){
  let query=body.query;const user=await biPrincipal(event),saved=event.context.biExecutingSaved
  if(user.role==='viewer'){if(body.kind!=='explore'||!biId(body.id))throw createError({statusCode:403,statusMessage:'bi_saved_reports_only'});await authorizeBiContent(event,'explore',body.id);query=(await biDefinition(event,'explore',body.id)).query;event.context.biExecutingSaved=true}
  try{if(!biObject(body.row)||typeof body.next!=='string')throw createError({statusCode:400,statusMessage:'bi_invalid_drill'});const result=await drillBiTable(event,query,body.row,body.next);await recordBiRead(event,'report.drill');return result}finally{event.context.biExecutingSaved=saved}
 }
 if(!biKinds.includes(body.kind as BiKind)||!biId(body.id)||body.days!==undefined&&![7,30,90].includes(Number(body.days)))throw createError({statusCode:400,statusMessage:'bi_invalid_content'})
 const result=await executeBiContent(event,body.kind as BiKind,body.id,{days:body.days as 7|30|90|undefined,...readBiOptions(body)});await recordBiRead(event,'report.read:'+body.kind+':'+body.id);return result
 }finally{release()}
})
