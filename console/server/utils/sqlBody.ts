import {createError,getHeader,type H3Event} from 'h3'
export async function readSqlBody(event:H3Event,max=256*1024):Promise<Record<string,unknown>>{
 const request=event.node.req
 const fail=(statusCode:number,statusMessage:string)=>{event.node.res.setHeader('Connection','close');request.resume();return createError({statusCode,statusMessage})}
 if(!(getHeader(event,'content-type')??'').toLowerCase().startsWith('application/json'))throw fail(415,'sql_json_required')
 const declared=getHeader(event,'content-length');if(declared!==undefined&&(!/^[0-9]+$/.test(declared)||Number(declared)>max))throw fail(413,'sql_body_too_large')
 const chunks:Buffer[]=[];let bytes=0,timedOut=false
 const timer=setTimeout(()=>{timedOut=true;request.destroy(Error('body_timeout'))},10000);timer.unref?.()
 try{
  for await(const chunk of request.iterator({destroyOnReturn:false})){
   const buffer=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);bytes+=buffer.length
   if(bytes>max)throw fail(413,'sql_body_too_large');chunks.push(buffer)
  }
  let parsed:unknown;try{parsed=JSON.parse(Buffer.concat(chunks,bytes).toString('utf8'))}catch{throw createError({statusCode:400,statusMessage:'invalid_sql_body'})}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw createError({statusCode:400,statusMessage:'invalid_sql_body'})
  return parsed as Record<string,unknown>
 }catch(error){if((error as {statusCode?:number})?.statusCode)throw error;throw createError({statusCode:timedOut?408:400,statusMessage:timedOut?'sql_body_timeout':'invalid_sql_body'})}
 finally{clearTimeout(timer)}
}
