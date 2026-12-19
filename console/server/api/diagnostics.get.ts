import {parseDiagnosticQuery} from '../../shared/diagnostics/report'
import {fetchDiagnostics} from '../utils/diagnosticsSource'
export default defineEventHandler(async event=>{
 setHeader(event,'Cache-Control','no-store');const query=parseDiagnosticQuery(getQuery(event))
 if(!query)throw createError({statusCode:400,statusMessage:'invalid_diagnostics_query'})
 return fetchDiagnostics(event,query)
})
