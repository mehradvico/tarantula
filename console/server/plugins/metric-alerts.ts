import {defineNitroPlugin} from 'nitropack/runtime'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent} from 'h3'
import {checkMetricAlerts} from '../utils/metricAlerts.ts'
import {startAlertScheduler} from '../utils/alertScheduler.ts'
export default defineNitroPlugin(nitro=>{
 const scheduler=startAlertScheduler(async signal=>{
  const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request),event=createEvent(request,response);request.method='POST';event.context.biOwnerSystem=true
  try{await checkMetricAlerts(event,{signal})}finally{socket.destroy()}
 })
 nitro.hooks.hook('close',()=>scheduler.close())
})
