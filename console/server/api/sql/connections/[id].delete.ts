import {assertSameOrigin} from '../../../utils/origin.ts'
import {readSqlBody} from '../../../utils/sqlBody.ts'
import {deleteSqlConnection} from '../../../utils/sqlConnections.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readSqlBody(event,1024);if(!Number.isSafeInteger(body.expectedVersion))throw createError({statusCode:400,statusMessage:'invalid_sql_connection'});return deleteSqlConnection(event,getRouterParam(event,'id')??'',Number(body.expectedVersion))})
