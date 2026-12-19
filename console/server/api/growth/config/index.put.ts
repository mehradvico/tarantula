import {assertSameOrigin} from '../../../utils/origin'
import {saveGrowthDraft} from '../../../utils/growthConfig'
import {parseGrowthSpec} from '../../../../shared/growth/config'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const body=await readBody<Record<string,unknown>>(event),spec=parseGrowthSpec(body?.spec)
 if(!spec||!Number.isSafeInteger(body?.expectedVersion))throw createError({statusCode:400,statusMessage:'invalid_growth_config'})
 return saveGrowthDraft(event,spec,Number(body.expectedVersion))
})
