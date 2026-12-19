import {biPrincipal} from '../../utils/biAccess.ts'
import {serverBiPdfRequest} from '../../utils/biPdf.ts'
import {holdBiWork} from '../../utils/biWork.ts'
import {biId,biKinds,type BiKind} from '../../../shared/bi/types.ts'
import {executeBiContent} from '../../utils/biExecution.ts'
import {csvBiResult,printBiResult,xlsxBiResult} from '../../utils/biExport.ts'
import {recordBiRead} from '../../utils/biReadAudit.ts'
export default defineEventHandler(async event=>{
 const release=await holdBiWork(event);try{
 setHeader(event,'Cache-Control','no-store');setHeader(event,'X-Content-Type-Options','nosniff');setHeader(event,'Referrer-Policy','no-referrer')
 const query=getQuery(event),format=String(query.format??'csv'),language=String(query.language??'fa'),kind=query.kind as BiKind,id=query.id
 if(!biKinds.includes(kind)||!biId(id)||!['csv','xlsx','print','pdf'].includes(format)||!['fa','en'].includes(language))throw createError({statusCode:400,statusMessage:'bi_invalid_export'})
 const exportScope=(await biPrincipal(event)).scope;const result=await executeBiContent(event,kind,id);await recordBiRead(event,'report.export:'+kind+':'+id)
 setHeader(event,'X-Tarantula-Truncated',result.tables.some(item=>item.table.truncated)?'true':'false');setHeader(event,'X-Tarantula-Generated-At',result.generatedAt)
 if(format==='pdf'){const bytes=await serverBiPdfRequest(event,result,language as 'fa'|'en',exportScope);setHeader(event,'Content-Type','application/pdf');setHeader(event,'Content-Disposition','attachment; filename="tarantula-report.pdf"');return bytes}
 if(format==='print'){const page=printBiResult(result,language as 'fa'|'en',true);setHeader(event,'Content-Type','text/html; charset=utf-8');setHeader(event,'Content-Security-Policy',`default-src 'none'; script-src 'nonce-${page.nonce}'; style-src 'self' 'nonce-${page.nonce}'; font-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`);return page.html}
 if(format==='xlsx'){setHeader(event,'Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');setHeader(event,'Content-Disposition','attachment; filename="tarantula-report.xlsx"');return xlsxBiResult(result,language as 'fa'|'en')}
 const file=csvBiResult(result);setHeader(event,'Content-Type',file.type);setHeader(event,'Content-Disposition','attachment; filename="'+file.name+'"');return file.bytes
 }finally{release()}
})
