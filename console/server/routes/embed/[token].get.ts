import {serveExternalBiEmbed} from '../../utils/biExternalEmbed.ts'
export default defineEventHandler(event=>serveExternalBiEmbed(event,getRouterParam(event,'token')??''))
