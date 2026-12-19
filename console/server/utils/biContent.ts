import {resolve} from 'node:path'
import type {H3Event} from 'h3'
import {readBiDefinitions} from './biDefinitions.ts'
import {readBiState} from './biState.ts'
import {biPrincipal,biContentAllowed} from './biAccess.ts'
import {biId,biKinds,biName,type BiContent,type BiKind} from '../../shared/bi/types.ts'
import {readMarketingSavedRaw} from './marketingSaved.ts'
interface RawDefinition{id:string;name:string;version?:number;createdAt:string;updatedAt?:string;type?:string;ownerUid?:number;folderId?:string;[key:string]:unknown}
export async function rawBiDefinitions(event:H3Event){
 const config=useRuntimeConfig(event),project=String(config.projectId)
 const load=async(path:unknown)=>{if(!path)return [];const rows=await readBiDefinitions<RawDefinition>(event,resolve(String(path)),project);if(rows.length>50||rows.some(row=>!row||!biId(row.id)||!biName(row.name)||typeof row.createdAt!=='string'))throw createError({statusCode:503,statusMessage:'bi_content_unavailable'});return rows}
 // Sequential bounded file reads; do not load every history/result concurrently.
 const reports=await load(config.reportsFile),dashboards=await load(config.dashboardsFile),sql=await load(config.sqlQueriesFile)
 const marketing=await readMarketingSavedRaw(event)
 // Keep the legacy reports file and its strict validator unchanged.
 return {reports:[...reports,...marketing.reports.map(row=>({...row}))] as RawDefinition[],dashboards,sql}
}
export async function allBiContent(event:H3Event):Promise<BiContent[]>{
 const state=await readBiState(event),raw=await rawBiDefinitions(event),items:BiContent[]=[]
 function add(kind:BiKind,row:RawDefinition){const meta=state.metadata.find(item=>item.kind===kind&&item.id===row.id),href=kind==='explore'?'/reports/explore?report=':kind==='report'?'/reports?report=':kind==='dashboard'?'/bi?dashboard=':kind==='sql'?'/reports/sql?query=':'/bi?model='
  items.push({kind,id:row.id,name:row.name,version:row.version??1,owner:meta?.owner??row.ownerUid??null,folder:meta?meta.folder:row.folderId??null,tags:meta?.tags??(row.type==='marketing'?['مارکتینگ']:[]),updatedAt:row.updatedAt??row.createdAt,href:(row.type==='marketing'?'/marketing?saved=':href)+encodeURIComponent(row.id)})
 }
 for(const row of raw.reports)add(row.type==='explore'?'explore':'report',row)
 for(const row of raw.dashboards)add('dashboard',row)
 for(const row of raw.sql)add('sql',row)
 for(const row of state.models)add('model',{...row,ownerUid:row.owner})
 return items
}
export async function listBiContent(event:H3Event,search='',folder?:string,tag?:string){
 const principal=await biPrincipal(event),items=await allBiContent(event),normalize=(text:string)=>text.normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase(),term=normalize(search.slice(0,200))
 return items.filter(item=>biContentAllowed(principal,item)&&(!folder||(folder==='unfiled'?item.folder===null:item.folder===folder))&&(!tag||item.tags.includes(tag))&&(!term||normalize(item.name+' '+item.tags.join(' ')).includes(term))).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
}
export async function biDefinition(event:H3Event,kind:BiKind,id:string){
 if(!biKinds.includes(kind)||!biId(id))throw createError({statusCode:400,statusMessage:'bi_invalid_content'})
 if(kind==='model'){const model=(await readBiState(event)).models.find(row=>row.id===id);if(!model)throw createError({statusCode:404,statusMessage:'bi_content_missing'});return model as unknown as RawDefinition}
 const raw=await rawBiDefinitions(event),rows=kind==='dashboard'?raw.dashboards:kind==='sql'?raw.sql:raw.reports
 const definition=rows.find(row=>row.id===id&&(kind!=='report'&&kind!=='explore'||(row.type==='explore')===(kind==='explore')))
 if(!definition)throw createError({statusCode:404,statusMessage:'bi_content_missing'});return definition
}
