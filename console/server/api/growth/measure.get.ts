import {measureGrowth} from '../../utils/growthMeasure.ts'
import {holdBiWork} from '../../utils/biWork.ts'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');const q=getQuery(event),release=await holdBiWork(event);try{return await measureGrowth(event,String(q.kind??''),String(q.key??''),Number(q.revision),Number(q.days??30))}finally{release()}})
