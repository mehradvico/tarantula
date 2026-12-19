import {listDashboards} from '../../utils/dashboardDefinitions'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');return listDashboards(event)})
