import type {H3Event} from 'h3'
import {biPrincipal} from './biAccess.ts'
let active=0
const buckets=new Map<string,{at:number;count:number}>()
export async function holdBiWork(event:H3Event){
 const user=await biPrincipal(event),key=String(useRuntimeConfig(event).projectId)+':'+user.uid,now=Date.now(),old=buckets.get(key),bucket=old&&now-old.at<60000?old:{at:now,count:0}
 if(active>=2||bucket.count>=30)throw createError({statusCode:429,statusMessage:'bi_queries_busy'})
 if(buckets.size>=100&&!buckets.has(key))buckets.delete(buckets.keys().next().value!)
 bucket.count++;buckets.set(key,bucket);active++;let released=false
 return ()=>{if(!released){released=true;active--}}
}
