import {assertSameOrigin} from '../../../utils/origin.ts'
import {readSqlBody} from '../../../utils/sqlBody.ts'
import {saveSqlConnection} from '../../../utils/sqlConnections.ts'
import {parseSqlConnectionInput} from '../../../../shared/reports/sql.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readSqlBody(event,32768),input=parseSqlConnectionInput(body.input)
 if(!input||!(body.id===null||typeof body.id==='string')||!Number.isSafeInteger(body.expectedVersion))throw createError({statusCode:400,statusMessage:'invalid_sql_connection'})
 return saveSqlConnection(event,body.id as string|null,input,Number(body.expectedVersion))
})
