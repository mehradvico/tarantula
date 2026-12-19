import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
import {runMarketingReport,assertMarketingScope} from '../../utils/marketingReport.ts'
import {marketingExportResult,marketingBoards,parseMarketingPivotSpec,type MarketingBoard} from '../../utils/marketingExport.ts'
import {holdBiWork} from '../../utils/biWork.ts'
import {recordBiRead} from '../../utils/biReadAudit.ts'
import {csvBiResult,xlsxBiResult,printBiResult} from '../../utils/biExport.ts'
import {serverBiPdfRequest} from '../../utils/biPdf.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);const release=await holdBiWork(event)
 try{
  const body=await readSqlBody(event,16*1024)
  if(!['csv','json','xlsx','print','pdf'].includes(String(body.format))||!marketingBoards.includes(body.board as MarketingBoard))throw createError({statusCode:400,statusMessage:'marketing_invalid_export'})
  const pivot=parseMarketingPivotSpec(body.pivot)
  const {report,scope,version,generatedAt}=await runMarketingReport(event,body.filters),result=marketingExportResult(report,body.board as MarketingBoard,version,generatedAt,pivot)
  await recordBiRead(event,'report.export');await assertMarketingScope(event,scope)
  setHeader(event,'Cache-Control','no-store');setHeader(event,'X-Content-Type-Options','nosniff');setHeader(event,'Referrer-Policy','no-referrer')
  const name='tarantula-marketing-'+body.board
  if(body.format==='json'){setHeader(event,'Content-Type','application/json; charset=utf-8');setHeader(event,'Content-Disposition',`attachment; filename="${name}.json"`);return result}
  if(body.format==='pdf'){const bytes=await serverBiPdfRequest(event,result,'fa',scope);await assertMarketingScope(event,scope);setHeader(event,'Content-Type','application/pdf');setHeader(event,'Content-Disposition',`attachment; filename="${name}.pdf"`);return bytes}
  if(body.format==='print'){const page=printBiResult(result,'fa',true);setHeader(event,'Content-Type','text/html; charset=utf-8');setHeader(event,'Content-Security-Policy',`default-src 'none'; script-src 'nonce-${page.nonce}'; style-src 'self' 'nonce-${page.nonce}'; font-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'`);return page.html}
  if(body.format==='xlsx'){setHeader(event,'Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');setHeader(event,'Content-Disposition',`attachment; filename="${name}.xlsx"`);return xlsxBiResult(result,'fa')}
  const file=csvBiResult(result);setHeader(event,'Content-Type',file.type);setHeader(event,'Content-Disposition',`attachment; filename="${name}.${file.type==='application/zip'?'zip':'csv'}"`);return file.bytes
 }finally{release()}
})
