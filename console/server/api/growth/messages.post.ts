import {changeMessages} from '../../utils/growthMessages.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {assertSameOrigin} from '../../utils/origin.ts'
import {biObject} from '../../../shared/bi/types.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readSqlBody(event,128*1024);if(!biObject(body)||!['save','publish','rollback'].includes(String(body.operation)))throw createError({statusCode:400,statusMessage:'invalid_message'});return changeMessages(event,body as unknown as Parameters<typeof changeMessages>[1])})
