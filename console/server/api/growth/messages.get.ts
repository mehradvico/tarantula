import {adminMessages} from '../../utils/growthMessages.ts'
export default defineEventHandler(event=>{setHeader(event,'Cache-Control','no-store');return adminMessages(event)})
