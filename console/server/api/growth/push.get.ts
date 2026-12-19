import {adminPush} from '../../utils/growthPush.ts'
export default defineEventHandler(event=>{setHeader(event,'Cache-Control','no-store');return adminPush(event)})
