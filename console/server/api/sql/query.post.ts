import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {resolveSqlConnection} from '../../utils/sqlConnections.ts'
import {fetchSqlQuery} from '../../utils/sqlSource.ts'
import {parseSqlRequest} from '../../../shared/reports/sql.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const request=parseSqlRequest(await readSqlBody(event));if(!request)throw createError({statusCode:400,statusMessage:'invalid_sql_query'});return fetchSqlQuery(event,await resolveSqlConnection(event,request.connectionId),request)})
