import {readMarketingState} from '../../utils/marketingWorkspace.ts'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');return readMarketingState(event)})
