import {assertGrowthClient} from '../../utils/growthClient.ts'
import {publicPush} from '../../utils/growthPush.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
export default defineEventHandler(async event=>{assertGrowthClient(event,120);return publicPush(event,await readSqlBody(event,8192))})
