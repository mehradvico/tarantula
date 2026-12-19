import {createHash,timingSafeEqual} from 'node:crypto'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent,type H3Event} from 'h3'
import {readBiState,biSystemEvent} from './biState.ts'
import {biPrincipal,requireBiRole} from './biAccess.ts'
import {biDefinition} from './biContent.ts'
import {biContentFingerprint} from './biFingerprint.ts'
import {executeBiContent} from './biExecution.ts'
import {holdBiWork} from './biWork.ts'
import {printBiResult} from './biExport.ts'
import {recordBiRead} from './biReadAudit.ts'
/** Explicit, operator-enabled public capability for ONE saved, locked report. Admin shares never enter this path. */
async function renderExternalBiEmbed(event:H3Event,token:string){
 setHeader(event,'Cache-Control','no-store');setHeader(event,'Referrer-Policy','no-referrer');setHeader(event,'X-Robots-Tag','noindex, nofollow');setHeader(event,'X-Content-Type-Options','nosniff')
 if(process.env.NUXT_BI_EXTERNAL_EMBED!=='true')throw createError({statusCode:503,statusMessage:'bi_external_embed_disabled'})
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw createError({statusCode:404,statusMessage:'bi_share_missing'})
 const query=getQuery(event),language=query.language??'fa'
 if(Object.keys(query).some(key=>key!=='language')||!['fa','en'].includes(String(language)))throw createError({statusCode:400,statusMessage:'bi_share_locked'})
 const hash=createHash('sha256').update(token).digest(),state=await readBiState(event),share=state.shares.find(row=>timingSafeEqual(Buffer.from(row.hash,'hex'),hash))
 if(!share||share.mode!=='external'||share.revoked||Date.parse(share.expiresAt)<=Date.now()||!share.origins.length||!share.boundScope)throw createError({statusCode:410,statusMessage:'bi_share_expired'})
 // iframe requests normally omit Origin; require an exact approved HTTPS referrer origin too.
 let origin='';try{origin=new URL(getHeader(event,'referer')??'').origin}catch{}
 if(!share.origins.includes(origin)||getHeader(event,'sec-fetch-dest')!=='iframe')throw createError({statusCode:403,statusMessage:'bi_embed_origin_denied'})
 const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request),creator=biSystemEvent(createEvent(request,response),share.owner),controller=new AbortController(),abort=()=>controller.abort();event.node.res.once('close',abort)
 let release:(()=>void)|undefined
 async function current(){
  const starting=await readBiState(creator),user=await biPrincipal(creator);requireBiRole(user,'owner');const latest=await readBiState(creator),record=latest.shares.find(row=>row.id===share!.id)
  if(!record||record.revoked||record.mode!=='external'||Date.parse(record.expiresAt)<=Date.now()||record.boundScope!==user.scope||!record.origins.includes(origin)||((await biDefinition(creator,record.kind,record.contentId)).version??1)!==record.contentVersion||await biContentFingerprint(creator,record.kind,record.contentId)!==record.contentHash)throw createError({statusCode:410,statusMessage:'bi_share_content_changed'})
  const finalState=await readBiState(creator),finalRecord=finalState.shares.find(row=>row.id===share!.id),approved=(process.env.NUXT_BI_EMBED_ALLOWED_ORIGINS??'').split(',').map(value=>value.trim())
  if(finalState.version!==starting.version||!finalRecord||finalRecord.revoked||Date.parse(finalRecord.expiresAt)<=Date.now()||process.env.NUXT_BI_EXTERNAL_EMBED!=='true'||!approved.includes(origin))throw createError({statusCode:410,statusMessage:'bi_share_expired'})
 }
 try{
  await current();release=await holdBiWork(creator)
  const result=await executeBiContent(creator,share.kind,share.contentId,{signal:controller.signal});if(result.version!==share.contentVersion)throw createError({statusCode:410,statusMessage:'bi_share_content_changed'})
  await recordBiRead(creator,'embed.external.read:'+share.id);await current()
  const page=printBiResult(result,language as 'fa'|'en'),html=page.html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<div class="tools">[\s\S]*?<\/div>/,'')
  setHeader(event,'Content-Security-Policy',"default-src 'none'; style-src 'self' 'nonce-"+page.nonce+"'; font-src 'self'; img-src 'self'; frame-ancestors "+share.origins.join(' ')+"; sandbox allow-same-origin; base-uri 'none'; form-action 'none'")
  setHeader(event,'Content-Type','text/html; charset=utf-8');return html
 }finally{release?.();controller.abort();event.node.res.removeListener('close',abort);socket.destroy()}
}

let embedActive=0
const embedBuckets=new Map<string,{at:number;count:number}>()
export async function serveExternalBiEmbed(event:H3Event,token:string){
 const now=Date.now(),key=event.node.req.socket.remoteAddress??'unknown',previous=embedBuckets.get(key),bucket=previous&&now-previous.at<60000?previous:{at:now,count:0}
 if(embedActive>=2||bucket.count>=60)throw createError({statusCode:429,statusMessage:'bi_queries_busy'})
 if(embedBuckets.size>=128&&!embedBuckets.has(key))embedBuckets.delete(embedBuckets.keys().next().value!)
 bucket.count++;embedBuckets.set(key,bucket);embedActive++
 try{return await renderExternalBiEmbed(event,token)}finally{embedActive--}
}
