import {biContentFingerprint} from './biFingerprint.ts'
import {holdBiWork} from './biWork.ts'
import {createHash,timingSafeEqual} from 'node:crypto'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent,type H3Event} from 'h3'
import {authRequired,readSession} from './session.ts'
import {biPrincipal,requireBiRole} from './biAccess.ts'
import {readBiState,biSystemEvent} from './biState.ts'
import {biDefinition} from './biContent.ts'
import {executeBiContent} from './biExecution.ts'
import {csvBiResult,printBiResult,xlsxBiResult} from './biExport.ts'
import {recordBiRead} from './biReadAudit.ts'
/** Sharing stays inside the Pastil-admin trust boundary. The token never replaces an admin login. */
export async function serveBiShare(event:H3Event,token:string){
 setHeader(event,'Cache-Control','no-store');setHeader(event,'Referrer-Policy','no-referrer');setHeader(event,'X-Robots-Tag','noindex, nofollow');setHeader(event,'X-Content-Type-Options','nosniff')
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw createError({statusCode:404,statusMessage:'bi_share_missing'})
 if(authRequired()&&!readSession(event)){
  const target='/shared/'+encodeURIComponent(token)
  return sendRedirect(event,'/login?returnTo='+encodeURIComponent(target),302)
 }
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw createError({statusCode:404,statusMessage:'bi_share_missing'})
 const hash=createHash('sha256').update(token).digest(),state=await readBiState(event),share=state.shares.find(row=>timingSafeEqual(Buffer.from(row.hash,'hex'),hash))
 if(!share||share.mode==='external'||share.revoked||Date.parse(share.expiresAt)<=Date.now())throw createError({statusCode:410,statusMessage:'bi_share_expired'})
 const query=getQuery(event),format=query.format??'html',language=query.language??'fa'
 if(Object.keys(query).some(key=>!['format','language'].includes(key))||!['html','print','csv','xlsx','json'].includes(String(format))||!['fa','en'].includes(String(language)))throw createError({statusCode:400,statusMessage:'bi_share_locked'})
 const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request),creator=biSystemEvent(createEvent(request,response),share.owner)
 try{requireBiRole(await biPrincipal(creator),'owner');const current=await biDefinition(creator,share.kind,share.contentId);if((current.version??1)!==share.contentVersion)throw createError({statusCode:410,statusMessage:'bi_share_content_changed'})}finally{socket.destroy()}
 // Execute as the signed-in recipient, preserving their content and row/column permissions.
 const recipient=await biPrincipal(event);if(await biContentFingerprint(event,share.kind,share.contentId)!==share.contentHash)throw createError({statusCode:410,statusMessage:'bi_share_content_changed'})
 const release=await holdBiWork(event);try{
 const result=await executeBiContent(event,share.kind,share.contentId);if(result.version!==share.contentVersion||await biContentFingerprint(event,share.kind,share.contentId)!==share.contentHash)throw createError({statusCode:410,statusMessage:'bi_share_content_changed'});if((await biPrincipal(event)).scope!==recipient.scope)throw createError({statusCode:403,statusMessage:'bi_access_denied'});await recordBiRead(event,'share.read:'+share.id)
 setHeader(event,'X-Tarantula-Truncated',result.tables.some(item=>item.table.truncated)?'true':'false')
 const ancestors=["'self'",...share.origins].join(' ')
 if(format==='json'){setHeader(event,'Content-Security-Policy',"default-src 'none'; frame-ancestors "+ancestors);return result}
 if(format==='xlsx'){setHeader(event,'Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');setHeader(event,'Content-Disposition','attachment; filename="tarantula-shared.xlsx"');return xlsxBiResult(result,language as 'fa'|'en')}
 if(format==='csv'){const file=csvBiResult(result);setHeader(event,'Content-Type',file.type);setHeader(event,'Content-Disposition','attachment; filename="'+file.name+'"');return file.bytes}
 const page=printBiResult(result,language as 'fa'|'en',format==='print')
 setHeader(event,'Content-Security-Policy',`default-src 'none'; script-src 'nonce-${page.nonce}'; style-src 'self' 'nonce-${page.nonce}'; font-src 'self'; img-src 'self'; frame-ancestors ${ancestors}; base-uri 'none'; form-action 'none'`)
 setHeader(event,'Content-Type','text/html; charset=utf-8');return page.html
 }finally{release()}
}
