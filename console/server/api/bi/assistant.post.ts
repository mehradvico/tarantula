import {suggestBiLlm} from '../../utils/biLlm.ts'
import {holdBiWork} from '../../utils/biWork.ts'
import {suggestBiQuestion} from '../../../shared/bi/assistant.ts'
import {biObject} from '../../../shared/bi/types.ts'
import {authorizeBiQuery,biPrincipal,requireBiRole} from '../../utils/biAccess.ts'
import {assertSameOrigin} from '../../utils/origin.ts'
import {readSqlBody} from '../../utils/sqlBody.ts'
export default defineEventHandler(async event=>{
 assertSameOrigin(event);setHeader(event,'Cache-Control','no-store');requireBiRole(await biPrincipal(event),'analyst')
 const body=await readSqlBody(event,4096);if(!biObject(body)||typeof body.question!=='string')throw createError({statusCode:400,statusMessage:'bi_question_unsupported'})
 if(body.mode==='remote'){const release=await holdBiWork(event);try{return await suggestBiLlm(event,body.question,body.consent===true)}finally{release()}}
 let suggestion;try{suggestion=suggestBiQuestion(body.question)}catch{throw createError({statusCode:400,statusMessage:'bi_question_unsupported'})}
 if(suggestion.query.dataset!=='events'&&String(useRuntimeConfig(event).projectId)!=='pastil')throw createError({statusCode:403,statusMessage:'project_not_supported'})
 await authorizeBiQuery(event,suggestion.query);return suggestion
})
