import {clientIp} from './rateLimit.ts'
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import type {H3Event} from 'h3'
import {issueSession} from './session.ts'
const cookie='tk_pastil_sso',path='/auth/pastil',proof=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value)
function origin(value:unknown){const text=String(value).replace(/\/$/,'');const url=new URL(text);if(url.protocol!=='https:'||url.username||url.password||url.origin!==text)throw Error('invalid_sso_origin');return text}
function settings(event:H3Event){const config=useRuntimeConfig(event),secret=String(config.sessionSecret);if(secret.length<32)throw Error('sso_key_missing');return {secret,panel:origin(config.pastilPanelUrl),audience:origin(config.ssoPublicOrigin),api:origin(config.pastilApi),project:String(config.projectId)}}
function mac(secret:string,audience:string,project:string,value:string){return createHmac('sha256',secret).update(JSON.stringify(['pastil-console-sso-v1',audience,project,value])).digest()}
function headers(event:H3Event){setHeader(event,'Cache-Control','no-store');setHeader(event,'Referrer-Policy','no-referrer');setHeader(event,'X-Content-Type-Options','nosniff')}
const buckets=new Map<string,{at:number;count:number}>()
function rate(event:H3Event){const key=clientIp(event),now=Date.now(),old=buckets.get(key),item=old&&now-old.at<60000?old:{at:now,count:0};if(item.count>=20)throw createError({statusCode:429,statusMessage:'sso_busy'});if(buckets.size>=128&&!buckets.has(key))buckets.delete(buckets.keys().next().value!);item.count++;buckets.set(key,item)}
export function beginPastilSso(event:H3Event){
 headers(event);rate(event)
 try{
  const config=settings(event),state=randomBytes(32).toString('base64url'),verifier=randomBytes(32).toString('base64url'),challenge=createHash('sha256').update(verifier).digest('base64url')
  const payload=Buffer.from(JSON.stringify({state,verifier,exp:Math.floor(Date.now()/1000)+120})).toString('base64url')
  setCookie(event,cookie,payload+'.'+mac(config.secret,config.audience,config.project,payload).toString('base64url'),{httpOnly:true,secure:true,sameSite:'lax',path,maxAge:120})
  const bridge=new URL('/tarantula-bridge',config.panel);bridge.searchParams.set('state',state);bridge.searchParams.set('challenge',challenge);return sendRedirect(event,bridge.href,303)
 }catch{return sendRedirect(event,'/login?sso=failed',303)}
}
let active=0
export async function finishPastilSso(event:H3Event){
 headers(event);rate(event)
 const value=getCookie(event,cookie);deleteCookie(event,cookie,{path,secure:true,sameSite:'lax'})
 if(active>=4)return sendRedirect(event,'/login?sso=failed',303);active++
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000),abort=()=>controller.abort();event.node.res.once('close',abort)
 try{
  const config=settings(event),query=getQuery(event);if(!proof(query.code)||!proof(query.state)||!value||value.length>1024)throw Error()
  const parts=value.split('.');if(parts.length!==2||!proof(parts[1])||!/^[A-Za-z0-9_-]{1,800}$/.test(parts[0]!))throw Error()
  const signature=Buffer.from(parts[1]!,'base64url'),expected=mac(config.secret,config.audience,config.project,parts[0]!)
  if(signature.length!==expected.length||!timingSafeEqual(signature,expected))throw Error()
  const pending=JSON.parse(Buffer.from(parts[0]!,'base64url').toString('utf8'))
  if(!proof(pending.state)||!proof(pending.verifier)||pending.state!==query.state||!Number.isSafeInteger(pending.exp)||pending.exp<=Date.now()/1000||pending.exp>Date.now()/1000+120)throw Error()
  const response=await fetch(new URL('/api/tarantula-sso/redeem',config.api),{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({code:query.code,state:query.state,verifier:pending.verifier,audience:config.audience}),redirect:'error',cache:'no-store',signal:controller.signal})
  const reader=response.body?.getReader(),chunks:Uint8Array[]=[];let length=0
  if(reader)try{while(true){const next=await reader.read();if(next.done)break;length+=next.value.byteLength;if(length>2048){await reader.cancel();throw Error()}chunks.push(next.value)}}finally{reader.releaseLock()}
  if(!response.ok||controller.signal.aborted)throw Error()
  const result=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  if(result.superAdmin!==true||!Number.isSafeInteger(result.uid)||result.uid<1||result.uid>2147483647||typeof result.name!=='string'||result.name.length>160||/[\x00-\x1f\x7f]/.test(result.name))throw Error()
  // Same signed session used by ordinary Tarantula login; no app-auth or BI-policy bypass.
  issueSession(event,{uid:result.uid,name:result.name});return sendRedirect(event,'/',303)
 }catch{return sendRedirect(event,'/login?sso=failed',303)}
 finally{active--;clearTimeout(timer);controller.abort();event.node.res.removeListener('close',abort)}
}
