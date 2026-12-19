import {defineNitroPlugin} from 'nitropack/runtime'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent} from 'h3'
import {startAlertScheduler} from '../utils/alertScheduler.ts'
import {checkBiSubscriptions} from '../utils/biSubscriptions.ts'
export default defineNitroPlugin(nitro=>{
 const scheduler=startAlertScheduler(async signal=>{const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request);try{await checkBiSubscriptions(createEvent(request,response),signal)}finally{socket.destroy()}})
 nitro.hooks.hook('close',()=>scheduler.close())
})
