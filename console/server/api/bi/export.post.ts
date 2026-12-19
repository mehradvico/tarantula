import {serverBiPdfRequest} from '../../utils/biPdf.ts'
import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {holdBiWork} from '../../utils/biWork.ts'
import {biId,biKinds,biObject,type BiKind} from '../../../shared/bi/types.ts'
import {readBiOptions} from '../../utils/biOptions.ts'
import {executeBiContent,exploreBiTable} from '../../utils/biExecution.ts'
import {parseExploreQuery} from '../../../shared/reports/exploration.ts'
import {fetchBiReport} from '../../utils/biSource.ts'
import {biPrincipal,requireBiRole} from '../../utils/biAccess.ts'
import {csvBiResult,xlsxBiResult,printBiResult} from '../../utils/biExport.ts'
import {recordBiRead} from '../../utils/biReadAudit.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);const release=await holdBiWork(event);try{
 const body=await readSqlBody(event,64*1024);if(!biObject(body)||!['csv','xlsx','print','pdf'].includes(String(body.format))||!['fa','en'].includes(String(body.language)))throw createError({statusCode:400,statusMessage:'bi_invalid_export'})
 const exportScope=(await biPrincipal(event)).scope;let result
 if(body.query!==undefined){requireBiRole(await biPrincipal(event),'analyst');const query=parseExploreQuery(body.query);if(!query)throw createError({statusCode:400,statusMessage:'invalid_bi_query'});const table=exploreBiTable(await fetchBiReport(event,query));result={kind:'explore' as const,id:'preview',title:body.language==='fa'?'تحلیل سفارشی':'Exploration',version:1,tables:[{id:'preview',title:body.language==='fa'?'داده':'Data',table}],generatedAt:table.generatedAt}}
 else{if(!biKinds.includes(body.kind as BiKind)||!biId(body.id))throw createError({statusCode:400,statusMessage:'bi_invalid_export'});result=await executeBiContent(event,body.kind as BiKind,body.id,readBiOptions(body))}
 await recordBiRead(event,'report.export');setHeader(event,'Cache-Control','no-store');setHeader(event,'X-Content-Type-Options','nosniff');setHeader(event,'Referrer-Policy','no-referrer')
 if(body.format==='pdf'){const bytes=await serverBiPdfRequest(event,result,body.language as 'fa'|'en',exportScope);setHeader(event,'Content-Type','application/pdf');setHeader(event,'Content-Disposition','attachment; filename="tarantula-report.pdf"');return bytes}
 if(body.format==='print'){const page=printBiResult(result,body.language as 'fa'|'en',true);setHeader(event,'Content-Type','text/html; charset=utf-8');setHeader(event,'Content-Security-Policy',`default-src 'none'; script-src 'nonce-${page.nonce}'; style-src 'self' 'nonce-${page.nonce}'; font-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`);return page.html}
 if(body.format==='xlsx'){setHeader(event,'Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');setHeader(event,'Content-Disposition','attachment; filename="tarantula-report.xlsx"');return xlsxBiResult(result,body.language as 'fa'|'en')}
 const file=csvBiResult(result);setHeader(event,'Content-Type',file.type);setHeader(event,'Content-Disposition','attachment; filename="'+file.name+'"');return file.bytes
 }finally{release()}
})
