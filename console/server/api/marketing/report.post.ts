import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {runMarketingReport} from '../../utils/marketingReport.ts'
import {holdBiWork} from '../../utils/biWork.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');const release=await holdBiWork(event)
 try{const body=await readSqlBody(event,16*1024),{scope,...result}=await runMarketingReport(event,body.filters);return result}finally{release()}
})
