import {biId,biKinds,type BiKind} from '../../../shared/bi/types.ts'
import {authorizeBiContent,biPrincipal,requireBiRole} from '../../utils/biAccess.ts'
import {biDefinition} from '../../utils/biContent.ts'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');const query=getQuery(event),kind=query.kind as BiKind,id=query.id
 if(!biKinds.includes(kind)||!biId(id))throw createError({statusCode:400,statusMessage:'bi_invalid_content'})
 requireBiRole(await biPrincipal(event),'analyst');await authorizeBiContent(event,kind,id)
 const definition=await biDefinition(event,kind,id)
 return {kind,id,version:definition.version??1,revisions:Array.isArray(definition.history)?definition.history:[]}
})
