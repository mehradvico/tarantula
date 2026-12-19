import {biPrincipal,requireBiRole,scopeBiTable} from '../../utils/biAccess.ts'
import {assertSameOrigin} from '../../utils/origin.ts'
import {holdBiWork} from '../../utils/biWork.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {readBiState} from '../../utils/biState.ts'
import {biId} from '../../../shared/bi/types.ts'
import {recordBiRead} from '../../utils/biReadAudit.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');requireBiRole(await biPrincipal(event),'analyst')
 const body=await readSqlBody(event,4096);if(!biId(body.id)||!Number.isSafeInteger(body.version))throw createError({statusCode:400,statusMessage:'bi_source_missing'})
 const release=await holdBiWork(event)
 try{
  const principal=await biPrincipal(event),state=await readBiState(event),source=state.sources.find(row=>row.id===body.id)
  if(!source)throw createError({statusCode:404,statusMessage:'bi_source_missing'})
  if(source.version!==body.version)throw createError({statusCode:409,statusMessage:'bi_version_conflict'})
  const table=await scopeBiTable(event,source.id,source.table)
  await recordBiRead(event,'source.rows:'+source.id)
  if((await biPrincipal(event)).scope!==principal.scope||(await readBiState(event)).version!==state.version)throw createError({statusCode:409,statusMessage:'bi_version_conflict'})
  return {name:source.name,version:source.version,table}
 }finally{release()}
})
