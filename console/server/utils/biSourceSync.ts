import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent,type H3Event} from 'h3'
import {readBiState,biSystemEvent,mutateBiState} from './biState.ts'
import {changeBiWorkspace} from './biWorkspace.ts'
export async function syncBiSources(root:H3Event,signal:AbortSignal){
 if(process.env.NUXT_BI_SOURCE_SYNC!=='true')return
 const initial=await readBiState(root),due=initial.sources.filter(row=>row.kind==='http'&&row.sync?.enabled&&Date.parse(row.sync.nextAt)<=Date.now()).sort((a,b)=>Date.parse(a.sync!.nextAt)-Date.parse(b.sync!.nextAt)).slice(0,2)
 for(const source of due){if(signal.aborted)return
  const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request),event=biSystemEvent(createEvent(request,response),source.owner)
  try{
   const state=await readBiState(event),current=state.sources.find(row=>row.id===source.id)
   if(!current?.sync?.enabled||current.version!==source.version||current.sync.nextAt!==source.sync!.nextAt)continue
   await changeBiWorkspace(event,{operation:'source.refresh',id:source.id,expectedVersion:state.version},signal)
  }catch{
   if(signal.aborted)return
   const state=await readBiState(event)
   try{await mutateBiState(event,state.version,'source.sync.failed',next=>{if(signal.aborted)throw Error('cancelled');const current=next.sources.find(row=>row.id===source.id);if(current?.sync?.enabled&&current.version===source.version&&current.sync.nextAt===source.sync!.nextAt){current.sync={...current.sync,lastRun:new Date().toISOString(),lastError:'bi_source_sync_unavailable',nextAt:new Date(Date.now()+current.sync.minutes*60000).toISOString()}}})}catch{}
  }finally{socket.destroy()}
 }
}
