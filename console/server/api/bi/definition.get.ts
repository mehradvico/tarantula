import {biId,biKinds,type BiKind} from '../../../shared/bi/types.ts'
import {authorizeBiContent} from '../../utils/biAccess.ts'
import {biDefinition} from '../../utils/biContent.ts'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');const query=getQuery(event),kind=query.kind as BiKind,id=query.id;if(!biKinds.includes(kind)||!biId(id))throw createError({statusCode:400,statusMessage:'bi_invalid_content'});await authorizeBiContent(event,kind,id);const item=await biDefinition(event,kind,id)
 return {id:item.id,name:item.name,version:item.version??1,query:kind==='explore'?item.query:undefined,spec:kind==='dashboard'?item.spec:undefined,visualization:item.visualization}
})
