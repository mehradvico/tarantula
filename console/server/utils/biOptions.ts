import {biId,biObject} from '../../shared/bi/types.ts'
export function readBiOptions(body:Record<string,unknown>){
 if(body.days!==undefined&&![7,30,90].includes(body.days as number)||body.tab!==undefined&&body.tab!==''&&!biId(body.tab)||body.parameters!==undefined&&(!biObject(body.parameters)||Object.keys(body.parameters).length>5||Object.entries(body.parameters).some(([key,value])=>!biId(key)||typeof value!=='string'||value.length>200||/[\x00-\x1f\x7f]/.test(value))))throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'})
 return {days:body.days as 7|30|90|undefined,tab:body.tab?String(body.tab):undefined,parameters:body.parameters as Record<string,string>|undefined}
}
