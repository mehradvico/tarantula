import {assertGrowthClient} from '../../utils/growthClient.ts'
import {readMessages} from '../../utils/growthMessages.ts'
export default defineEventHandler(async event=>{assertGrowthClient(event);const value=(await readMessages(event)).published;if(!value)throw createError({statusCode:404,statusMessage:'messages_not_published'});return value})
