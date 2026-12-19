import {defineNitroPlugin} from 'nitropack/runtime'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent} from 'h3'
import {startAlertScheduler} from '../utils/alertScheduler.ts'
import {syncBiSources} from '../utils/biSourceSync.ts'
export default defineNitroPlugin(nitro=>{
 if(process.env.NUXT_BI_SOURCE_SYNC!=='true')return
 const scheduler=startAlertScheduler(async signal=>{const socket=new Socket(),req=new IncomingMessage(socket),res=new ServerResponse(req);try{await syncBiSources(createEvent(req,res),signal)}finally{socket.destroy()}})
 nitro.hooks.hook('close',()=>scheduler.close())
})
