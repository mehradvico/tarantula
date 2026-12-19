import {biPrincipal,requireBiRole} from '../../utils/biAccess.ts'
export default defineEventHandler(async event=>{
 requireBiRole(await biPrincipal(event),'owner');setHeader(event,'Cache-Control','no-store')
 const config=useRuntimeConfig(event)
 // Deliberately omit readKey, admin keys, database credentials and internal API address.
 return {id:String(config.projectId),writeKey:String(config.public.writeKey),collectUrl:String(config.public.collectUrl),sdkUrl:String(config.public.sdkUrl),management:'operator',privateKeysConfigured:{read:!!String(config.readKey),identity:String(config.appAuthAdminKey).length>=32}}
})
