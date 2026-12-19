import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto'
import {lookup} from 'node:dns/promises'
import {isIP} from 'node:net'
import {request} from 'node:https'
import type {H3Event} from 'h3'
import {importBiJson} from '../../shared/bi/sources.ts'
import {biObject} from '../../shared/bi/types.ts'
interface HttpConfig{url:string;headers:Record<string,string>}
function key(event:H3Event){const config=useRuntimeConfig(event),secret=String(config.connectorSecret||config.sessionSecret||'');if(secret.length<32)throw createError({statusCode:503,statusMessage:'bi_connector_key_missing'});return Buffer.from(hkdfSync('sha256',Buffer.from(secret),Buffer.from(String(config.projectId)),Buffer.from('tarantula-bi-http-v1'),32))}
export function sealBiHttp(event:H3Event,config:HttpConfig){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(event),iv);cipher.setAAD(Buffer.from(String(useRuntimeConfig(event).projectId)));const bytes=Buffer.concat([cipher.update(JSON.stringify(config),'utf8'),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64url')}
export function openBiHttp(event:H3Event,text:string):HttpConfig{
 try{if(text.length>16384||!text||!/^[A-Za-z0-9_-]+$/.test(text))throw Error();const bytes=Buffer.from(text,'base64url');if(bytes.length<29||bytes.toString('base64url')!==text)throw Error();const decipher=createDecipheriv('aes-256-gcm',key(event),bytes.subarray(0,12));decipher.setAAD(Buffer.from(String(useRuntimeConfig(event).projectId)));decipher.setAuthTag(bytes.subarray(12,28));const raw=JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8'));return validateBiHttp(raw)}catch{throw createError({statusCode:503,statusMessage:'bi_connector_credentials_unavailable'})}
}
export function validateBiHttp(raw:unknown):HttpConfig{
 if(!biObject(raw)||typeof raw.url!=='string'||raw.url.length>2000||!biObject(raw.headers))throw createError({statusCode:400,statusMessage:'bi_invalid_api_source'})
 let url:URL;try{url=new URL(raw.url)}catch{throw createError({statusCode:400,statusMessage:'bi_invalid_api_source'})}
 if(url.protocol!=='https:'||url.username||url.password||url.hash||url.port&&url.port!=='443')throw createError({statusCode:400,statusMessage:'bi_invalid_api_source'})
 const headers:Record<string,string>=Object.create(null)
 if(Object.keys(raw.headers).length>2)throw createError({statusCode:400,statusMessage:'bi_invalid_api_source'})
 for(const [name,value] of Object.entries(raw.headers)){if(!['authorization','x-api-key'].includes(name.toLowerCase())||typeof value!=='string'||value.length>2000||/[\r\n\x00-\x1f\x7f]/.test(value)||Object.keys(headers).some(key=>key.toLowerCase()===name.toLowerCase()))throw createError({statusCode:400,statusMessage:'bi_invalid_api_source'});headers[name]=value}
 return {url:url.href,headers}
}
export function publicAddress(address:string):boolean{
 if(isIP(address)===4){const p=address.split('.').map(Number);return p[0]!==0&&p[0]!==10&&p[0]!==127&&p[0]!<224&&!(p[0]===169&&p[1]===254)&&!(p[0]===172&&p[1]!>=16&&p[1]!<=31)&&!(p[0]===192&&(p[1]===168||p[1]===0||p[1]===2))&&!(p[0]===100&&p[1]!>=64&&p[1]!<=127)&&!(p[0]===198&&(p[1]===18||p[1]===19||p[1]===51))&&!(p[0]===203&&p[1]===0&&p[2]===113)}
 // Permit global-unicast IPv6 only; mapped/private/link-local/multicast forms are not accepted.
 return isIP(address)===6&&/^[23][a-f0-9]{0,3}:/i.test(address)&&!address.toLowerCase().startsWith('2001:db8:')&&!address.toLowerCase().startsWith('2002:')&&!address.toLowerCase().startsWith('3fff:')&&!/^2001:(?:[0-9a-f]{1,2}|0[0-9a-f]{1,2}|01[0-9a-f]{2}):/i.test(address)
}
function approved(event:H3Event,url:URL){
 let allowed:unknown;try{const text=process.env.NUXT_BI_API_ENDPOINTS??'[]';if(text.length>65536)throw Error();allowed=JSON.parse(text)}catch{throw createError({statusCode:503,statusMessage:'bi_api_policy_invalid'})}
 const project=String(useRuntimeConfig(event).projectId)
 if(!Array.isArray(allowed)||allowed.length>32||!allowed.some(item=>biObject(item)&&item.project===project&&item.url===url.href))throw createError({statusCode:403,statusMessage:'bi_api_endpoint_not_approved'})
}
let active=0
export async function fetchBiHttp(event:H3Event,config:HttpConfig,signal?:AbortSignal){
 const checked=validateBiHttp(config),url=new URL(checked.url);approved(event,url)
 if(active>=2)throw createError({statusCode:429,statusMessage:'bi_queries_busy'});active++
 const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,10000);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort()
 try{
  const addresses=await Promise.race([lookup(url.hostname,{all:true,verbatim:true}),new Promise<never>((_,reject)=>{controller.signal.addEventListener('abort',()=>reject(Error('bi_api_timeout')),{once:true});if(controller.signal.aborted)reject(Error('bi_api_timeout'))})])
  if(!addresses.length||addresses.some(item=>!publicAddress(item.address)))throw createError({statusCode:403,statusMessage:'bi_api_address_denied'})
  const address=addresses[0]!
  const text=await new Promise<string>((resolve,reject)=>{
   const req=request(url,{method:'GET',family:address.family,headers:{Accept:'application/json',...checked.headers},signal:controller.signal,lookup:(_host,_options,callback)=>callback(null,address.address,address.family)},res=>{
    if((res.statusCode??0)<200||(res.statusCode??0)>=300||!/^application\/(?:[a-z0-9.+-]+\+)?json(?:;|$)/i.test(String(res.headers['content-type']??''))||Number(res.headers['content-length'])>512*1024){res.destroy();reject(Error('bi_api_response_invalid'));return}
    const chunks:Buffer[]=[];let bytes=0
    res.on('data',(chunk:Buffer)=>{bytes+=chunk.length;if(bytes>512*1024){res.destroy(Error('bi_source_limit'));return}chunks.push(chunk)})
    res.on('end',()=>resolve(Buffer.concat(chunks,bytes).toString('utf8')));res.on('error',reject)
   });req.on('error',reject);req.end()
  })
  return importBiJson(text,512*1024)
 }catch(error){if((error as {statusCode?:number}).statusCode)throw error;throw createError({statusCode:503,statusMessage:'bi_api_source_unavailable'})}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();active--}
}
