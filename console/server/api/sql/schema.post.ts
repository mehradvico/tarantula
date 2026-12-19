import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {resolveSqlConnection} from '../../utils/sqlConnections.ts'
import {fetchSqlSchema} from '../../utils/sqlSource.ts'
import {sqlConnectionId} from '../../../shared/reports/sql.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readSqlBody(event,1024);if(!sqlConnectionId(body.connectionId))throw createError({statusCode:400,statusMessage:'invalid_sql_connection'});return fetchSqlSchema(event,await resolveSqlConnection(event,body.connectionId))})
