import {assertSameOrigin} from '../../utils/origin.ts'
import {changePush} from '../../utils/growthPush.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');return changePush(event,await readSqlBody(event,16384))})
