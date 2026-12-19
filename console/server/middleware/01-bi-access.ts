import {biPrincipal} from '../utils/biAccess.ts'
export default defineEventHandler(async event=>{
 const path=getRequestURL(event).pathname
 if(!path.startsWith('/api/')||path.startsWith('/api/auth/'))return
 const user=await biPrincipal(event)
 if(user.role==='owner')return
 // Old raw analytics/business routes cannot bypass BI row/column policy through a second UI.
 if(!path.startsWith('/api/bi/')&&!path.startsWith('/api/reports')&&!path.startsWith('/api/dashboards'))throw createError({statusCode:403,statusMessage:'bi_access_denied'})
 if(path==='/api/reports/query'||path==='/api/reports'&&event.method==='POST'){
  if(user.role==='viewer'||path==='/api/reports/query')throw createError({statusCode:403,statusMessage:'bi_access_denied'})
 }
 if(user.role==='viewer'&&event.method!=='GET'&&path!=='/api/bi/run'&&path!=='/api/bi/export'&&path!=='/api/dashboards/results'&&path!=='/api/bi/workspace'){
  // Saved dashboard POST results are read-only, all other mutations remain denied.
  if(!/^\/api\/dashboards\/[A-Za-z0-9_-]+\/results$/.test(path))throw createError({statusCode:403,statusMessage:'bi_access_denied'})
 }
})
