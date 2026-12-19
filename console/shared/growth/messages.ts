import {configKey,parseGrowthSpec,rolloutBucket,growthTimestamp,type ConfigContext,type GrowthConditions} from './config.ts'
export interface InAppMessage{key:string;name:string;enabled:boolean;trigger:string;goal:string;priority:number;kind:'banner'|'dialog';title:string;body:string;actionLabel:string;href:string;perSession:number;maxLifetime:number;cooldownHours:number;windowHours:number;rollout:number;salt:string;conditions:GrowthConditions;audience?:'viewed_item_without_cart';startsAt?:string;endsAt?:string}
export interface MessageSpec{messages:InAppMessage[]}
export interface MessageSnapshot extends MessageSpec{schemaVersion:1|2;projectId:string;version:number;publishedAt:string}
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
const text=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max&&!/[<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)
export const growthEvent=(value:unknown):value is string=>typeof value==='string'&&value.length<=64&&/^\$?[A-Za-z][A-Za-z0-9_.:-]*$/.test(value)&&!['$heartbeat','$page_engagement'].includes(value)&&!value.startsWith('in_app_')&&value!=='experiment_exposure'
export const messageHref=(value:unknown):value is string=>typeof value==='string'&&value.length<=500&&/^\/(?!\/)/.test(value)&&!/[\\\x00-\x20\x7f]/.test(value)&&!/%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i.test(value)
export function parseMessageSpec(raw:unknown):MessageSpec|null{
 if(!object(raw)||!Array.isArray(raw.messages)||raw.messages.length>50)return null;const messages:InAppMessage[]=[]
 for(const row of raw.messages){if(!object(row)||!configKey(row.key)||messages.some(item=>item.key===row.key)||!text(row.name,80)||!String(row.name).trim()||typeof row.enabled!=='boolean'||!growthEvent(row.trigger)||!growthEvent(row.goal)||!['banner','dialog'].includes(String(row.kind))||!text(row.title,100)||!String(row.title).trim()||!text(row.body,500)||!text(row.actionLabel,40)||!messageHref(row.href)||!Number.isInteger(row.priority)||Number(row.priority)<0||Number(row.priority)>100)return null
  for(const [field,min,max] of [['perSession',1,5],['maxLifetime',1,20],['cooldownHours',1,168],['windowHours',1,168]] as const)if(!Number.isInteger(row[field])||Number(row[field])<min||Number(row[field])>max)return null
  if(Number(row.maxLifetime)<Number(row.perSession))return null
  for(const field of ['startsAt','endsAt'])if(row[field]!==undefined&&(!growthTimestamp(row[field])))return null
  if(row.startsAt&&row.endsAt&&Date.parse(row.endsAt as string)<=Date.parse(row.startsAt as string))return null
  if(row.audience!==undefined&&row.audience!=='viewed_item_without_cart')return null
  const target=parseGrowthSpec({flags:[{key:row.key,value:true,enabled:row.enabled,rollout:row.rollout,salt:row.salt,conditions:row.conditions}]});if(!target)return null
  const flag=target.flags[0]!
  messages.push({key:row.key,name:row.name as string,enabled:row.enabled,trigger:row.trigger,goal:row.goal,kind:row.kind as InAppMessage['kind'],title:row.title as string,body:row.body as string,actionLabel:row.actionLabel as string,href:row.href,priority:Number(row.priority),perSession:Number(row.perSession),maxLifetime:Number(row.maxLifetime),cooldownHours:Number(row.cooldownHours),windowHours:Number(row.windowHours),rollout:flag.rollout,salt:flag.salt,conditions:flag.conditions,...(row.audience?{audience:row.audience as 'viewed_item_without_cart'}:{}),...(row.startsAt?{startsAt:row.startsAt as string}:{}),...(row.endsAt?{endsAt:row.endsAt as string}:{})})
 }if(new TextEncoder().encode(JSON.stringify({messages})).length>120000)return null;return {messages}
}
export function parseMessageSnapshot(raw:unknown):MessageSnapshot|null{if(!object(raw)||(raw.schemaVersion!==1&&raw.schemaVersion!==2)||typeof raw.projectId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(raw.projectId)||!Number.isSafeInteger(raw.version)||Number(raw.version)<1||typeof raw.publishedAt!=='string'||!Number.isFinite(Date.parse(raw.publishedAt)))return null;const spec=parseMessageSpec(raw);if(raw.schemaVersion===1&&spec?.messages.some(row=>row.audience))return null;return spec?{...spec,schemaVersion:raw.schemaVersion as 1|2,projectId:raw.projectId,version:Number(raw.version),publishedAt:raw.publishedAt}:null}
export function eligibleMessage(row:InAppMessage,snapshot:MessageSnapshot,subject:string|undefined,context:ConfigContext,now:number){
 if(!row.enabled||!subject||row.rollout<=0||row.startsAt&&now<Date.parse(row.startsAt)||row.endsAt&&now>=Date.parse(row.endsAt))return false
 const c=row.conditions,language=context.language?.toLowerCase();if(c.countries.length&&!c.countries.includes(context.country?.toUpperCase()??'')||c.languages.length&&!c.languages.some(value=>language===value||language?.startsWith(value+'-'))||c.appVersions.length&&!c.appVersions.includes(context.appVersion??''))return false
 return rolloutBucket(snapshot.projectId,row.key,row.salt,subject)<row.rollout
}
