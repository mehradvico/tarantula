import {listSqlConnections} from '../../../utils/sqlConnections.ts'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');return listSqlConnections(event)})
