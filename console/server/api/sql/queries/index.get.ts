import {listSqlQueries} from '../../../utils/sqlQueries.ts'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');return listSqlQueries(event)})
