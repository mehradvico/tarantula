import {assertSameOrigin} from '../../../utils/origin.ts'
import {readSqlBody} from '../../../utils/sqlBody.ts'
import {deleteSqlQuery} from '../../../utils/sqlQueries.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readSqlBody(event,1024);if(!Number.isSafeInteger(body.expectedVersion))throw createError({statusCode:400,statusMessage:'invalid_sql_definition'});return deleteSqlQuery(event,getRouterParam(event,'id')??'',Number(body.expectedVersion))})
