import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {mutateMarketingState} from '../../utils/marketingWorkspace.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');return mutateMarketingState(event,await readSqlBody(event,1200*1024))})
