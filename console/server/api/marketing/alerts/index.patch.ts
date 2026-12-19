import {assertSameOrigin} from '../../../utils/origin.ts'
import {readSqlBody} from '../../../utils/sqlBody.ts'
import {mutateMarketingAlerts} from '../../../utils/marketingAlerts.ts'
export default defineEventHandler(async event=>{assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');return mutateMarketingAlerts(event,await readSqlBody(event,8192))})
