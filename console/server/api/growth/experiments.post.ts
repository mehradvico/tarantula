import {changeExperiments} from '../../utils/growthExperiments.ts'
import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {biObject} from '../../../shared/bi/types.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readSqlBody(event,64*1024);if(!biObject(body)||!['save','publish','rollback'].includes(String(body.operation)))throw createError({statusCode:400,statusMessage:'invalid_experiment'});return changeExperiments(event,Number(body.expectedVersion),body.operation as 'save'|'publish'|'rollback',body.operation==='rollback'?body.version:body.spec)})
