import {assertSameOrigin} from '../../../utils/origin.ts'
import {readSqlBody} from '../../../utils/sqlBody.ts'
import {saveSqlQuery} from '../../../utils/sqlQueries.ts'
import {parseSqlRequest,sqlName} from '../../../../shared/reports/sql.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readSqlBody(event),spec=parseSqlRequest(body.spec)
 if(!spec||!sqlName(body.name)||!(body.id===null||typeof body.id==='string')||!Number.isSafeInteger(body.expectedVersion))throw createError({statusCode:400,statusMessage:'invalid_sql_definition'})
 return saveSqlQuery(event,body.id as string|null,body.name,spec,Number(body.expectedVersion))
})
