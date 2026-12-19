import {getGrowthConfig} from '../../../utils/growthConfig'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');return getGrowthConfig(event)})
