/** Only fixed, operator-chosen service URLs call this helper. No redirects or automatic retries. */
export async function biProviderHttp(url:string,init:RequestInit,max:number,timeout:number,signal?:AbortSignal){
 const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,timeout);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort()
 try{
  const response=await fetch(url,{...init,redirect:'error',signal:controller.signal}),reader=response.body?.getReader(),chunks:Uint8Array[]=[];let size=0
  if(Number(response.headers.get('content-length'))>max){await response.body?.cancel();throw Error('provider_response_limit')}
  if(reader)try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>max){await reader.cancel();throw Error('provider_response_limit')}chunks.push(part.value)}}finally{reader.releaseLock()}
  return {ok:response.ok,status:response.status,type:response.headers.get('content-type')??'',bytes:Buffer.concat(chunks)}
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
}
