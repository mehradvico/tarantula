import {defineNitroPlugin} from 'nitropack/runtime'
import {IncomingMessage,ServerResponse} from 'node:http'
import {Socket} from 'node:net'
import {createEvent} from 'h3'
import {processAlertDeliveries} from '../utils/alertDelivery.ts'
import {processPush} from '../utils/growthPush.ts'
export default defineNitroPlugin(nitro=>{if(process.env.NUXT_GROWTH_PUSH_WORKER!=='true'&&process.env.NUXT_ALERT_WEBHOOK_WORKER!=='true')return;let active=false,closed=false;const tick=async()=>{if(active||closed)return;active=true;const socket=new Socket(),request=new IncomingMessage(socket),response=new ServerResponse(request),event=createEvent(request,response);request.method='POST';event.context.biOwnerSystem=true;try{if(process.env.NUXT_GROWTH_PUSH_WORKER==='true')await processPush(event);if(process.env.NUXT_ALERT_WEBHOOK_WORKER==='true')await processAlertDeliveries(event)}catch{}finally{socket.destroy();active=false}};const timer=setInterval(()=>void tick(),30000);timer.unref?.();nitro.hooks.hook('close',()=>{closed=true;clearInterval(timer)})})
