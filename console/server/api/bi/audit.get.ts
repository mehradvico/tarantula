import {listBiAudit} from '../../utils/biReadAudit.ts'
export default defineEventHandler(event=>{setHeader(event,'Cache-Control','no-store');return listBiAudit(event)})
