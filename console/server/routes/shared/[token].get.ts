import {serveBiShare} from '../../utils/biSharing.ts'
export default defineEventHandler(event=>serveBiShare(event,getRouterParam(event,'token')??''))
