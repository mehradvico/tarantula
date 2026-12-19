import {biPrincipal} from '../../utils/biAccess.ts'
import {biLlmReady} from '../../utils/biLlm.ts'
import {biMailReady} from '../../utils/biMail.ts'
export default defineEventHandler(async event=>{const user=await biPrincipal(event);setHeader(event,'Cache-Control','no-store');return {llm:user.role!=='viewer'&&biLlmReady(),pdf:process.env.NUXT_BI_PDF_ENABLED==='true',pdfPersianFont:!!process.env.NUXT_BI_PDF_FONT,email:user.role==='owner'&&biMailReady(),sourceSync:user.role==='owner'&&process.env.NUXT_BI_SOURCE_SYNC==='true',externalEmbed:user.role==='owner'&&process.env.NUXT_BI_EXTERNAL_EMBED==='true'&&!!process.env.NUXT_BI_EMBED_ALLOWED_ORIGINS}})
