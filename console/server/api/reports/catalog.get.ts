import {fetchBiCatalog} from '../../utils/biSource'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');return fetchBiCatalog(event)})
