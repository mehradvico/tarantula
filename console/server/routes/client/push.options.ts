import {growthCors} from '../../utils/growthClient.ts'
export default defineEventHandler(event=>{growthCors(event);setHeader(event,'Access-Control-Max-Age','600');setResponseStatus(event,204);return null})
