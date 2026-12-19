import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {changeBiWorkspace} from '../../utils/biWorkspace.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');return changeBiWorkspace(event,await readSqlBody(event,300*1024))})
