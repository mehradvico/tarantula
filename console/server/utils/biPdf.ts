import type {H3Event} from 'h3'
import {biPrincipal} from './biAccess.ts'
import {onBiPolicyChange} from './biRevocation.ts'
import {readFile,stat} from 'node:fs/promises'
import {resolve} from 'node:path'
import type {BiRunResult} from './biExecution.ts'
import {printBiResult} from './biExport.ts'
import {biProviderHttp} from './biProviderHttp.ts'
let active=false
export async function serverBiPdf(result:BiRunResult,language:'fa'|'en',signal?:AbortSignal){
 if(process.env.NUXT_BI_PDF_ENABLED!=='true')throw createError({statusCode:503,statusMessage:'bi_pdf_not_configured'})
 if(active)throw createError({statusCode:429,statusMessage:'bi_queries_busy'});active=true
 try{
  let html=printBiResult(result,language).html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*>/gi,'')
  const form=new FormData(),font=process.env.NUXT_BI_PDF_FONT
  if(font){
   // Font path is operator-only and not accepted in any HTTP request.
   const file=resolve(font),info=await stat(file);if(!info.isFile()||info.size>4*1024*1024||!/[.]woff2$/i.test(file))throw Error('font_invalid')
   const bytes=await readFile(file);form.append('files',new Blob([new Uint8Array(bytes)],{type:'font/woff2'}),'report-font.woff2')
   html=html.replace('</head>',"<style>@font-face{font-family:ReportFont;src:url('report-font.woff2')}body{font-family:ReportFont,Arial,sans-serif}</style></head>")
  }else if(language==='fa')throw createError({statusCode:503,statusMessage:'bi_pdf_font_missing'})
  form.append('files',new Blob([html],{type:'text/html'}),'index.html');form.append('landscape','true');form.append('printBackground','true')
  // Dedicated isolated compose service; browser input can never select a host or URL.
  const reply=await biProviderHttp('http://bi-pdf:3000/forms/chromium/convert/html',{method:'POST',body:form},8*1024*1024,30000,signal)
  if(!reply.ok||!reply.type.toLowerCase().startsWith('application/pdf')||reply.bytes.subarray(0,5).toString()!=='%PDF-')throw Error('pdf_invalid')
  return reply.bytes
 }catch(error){if((error as {statusCode?:number}).statusCode)throw error;throw createError({statusCode:503,statusMessage:'bi_pdf_unavailable'})}
 finally{active=false}
}

export async function serverBiPdfRequest(event:H3Event,result:BiRunResult,language:'fa'|'en',expectedScope:string){
 const controller=new AbortController(),abort=()=>controller.abort(),unregister=onBiPolicyChange(abort);event.node.res.once('close',abort)
 try{
  if((await biPrincipal(event)).scope!==expectedScope)throw createError({statusCode:403,statusMessage:'bi_access_denied'})
  if(event.node.res.destroyed)abort()
  const bytes=await serverBiPdf(result,language,controller.signal)
  if(controller.signal.aborted||(await biPrincipal(event)).scope!==expectedScope)throw createError({statusCode:403,statusMessage:'bi_access_denied'})
  return bytes
 }finally{unregister();event.node.res.removeListener('close',abort);controller.abort()}
}
