import {defineNitroPlugin} from 'nitropack/runtime'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent} from 'h3'
import {startAlertScheduler} from '../utils/alertScheduler.ts'
import {checkMarketingAlerts} from '../utils/marketingAlerts.ts'
export default defineNitroPlugin(nitro=>{
 // Opt-in only. This discovery event is never used to evaluate a rule or send a webhook.
 if(process.env.NUXT_MARKETING_ALERT_WORKER!=='true')return
 const scheduler=startAlertScheduler(async signal=>{
  const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request);request.method='POST';const discovery=createEvent(request,response)
  try{await checkMarketingAlerts(discovery,{signal,worker:true})}finally{socket.destroy()}
 })
 nitro.hooks.hook('close',()=>scheduler.close())
})
