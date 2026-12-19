import {publicBiWorkspace} from '../../utils/biWorkspace.ts'
export default defineEventHandler(event=>{setHeader(event,'Cache-Control','no-store');return publicBiWorkspace(event)})
