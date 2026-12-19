import {assertSameOrigin} from '../../../utils/origin'
import {publishGrowthConfig} from '../../../utils/growthConfig'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readBody<Record<string,unknown>>(event)
 if(!Number.isSafeInteger(body?.expectedVersion))throw createError({statusCode:400,statusMessage:'invalid_growth_version'})
 return publishGrowthConfig(event,Number(body.expectedVersion))
})
