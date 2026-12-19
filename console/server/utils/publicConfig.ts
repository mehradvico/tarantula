import {timingSafeEqual} from 'node:crypto'
import type {H3Event} from 'h3'
import {publishedGrowthConfig} from './growthConfig.ts'
export function assertClientOrigin(event:H3Event,origin?:string){
 const allowed=String(useRuntimeConfig(event).clientOrigins??'').split(',').map(value=>value.trim()).filter(Boolean)
 if(origin&&!allowed.includes(origin.replace(/\/$/,'')))throw createError({statusCode:403,statusMessage:'origin_not_allowed'})
}
export async function publicConfiguration(event:H3Event,key:string,origin?:string){
 const config=useRuntimeConfig(event),publicConfig=config.public as {writeKey?:string},expected=String(publicConfig?.writeKey??''),actual=typeof key==='string'?key:''
 if(!expected||!actual||actual.length>200||Buffer.byteLength(actual)!==Buffer.byteLength(expected)||!timingSafeEqual(Buffer.from(actual),Buffer.from(expected)))throw createError({statusCode:401,statusMessage:'unknown_write_key'})
 assertClientOrigin(event,origin)
 const result=await publishedGrowthConfig(event)
 if(!result)throw createError({statusCode:404,statusMessage:'growth_not_published'})
 return result
}
