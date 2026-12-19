import {assertSameOrigin} from '../../../utils/origin'
import {rollbackGrowthConfig} from '../../../utils/growthConfig'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readBody<Record<string,unknown>>(event)
 if(!Number.isSafeInteger(body?.expectedVersion)||!Number.isSafeInteger(body?.publishedVersion)||Number(body.publishedVersion)<1)throw createError({statusCode:400,statusMessage:'invalid_growth_version'})
 return rollbackGrowthConfig(event,Number(body.publishedVersion),Number(body.expectedVersion))
})
