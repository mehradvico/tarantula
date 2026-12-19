export type ConfigValue=string|number|boolean
export type ConfigResult<T extends ConfigValue>=T extends boolean?boolean:T extends number?number:string
export interface ConfigContext {country?:string;language?:string;appVersion?:string}
export interface GrowthConditions {countries:string[];languages:string[];appVersions:string[]}
export interface GrowthFlag {key:string;value:ConfigValue;enabled:boolean;rollout:number;salt:string;conditions:GrowthConditions}
export interface GrowthSpec {flags:GrowthFlag[]}
export interface PublishedConfig extends GrowthSpec {schemaVersion:1;projectId:string;version:number;publishedAt:string}
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
const reserved=['__proto__','prototype','constructor']
export function configKey(value:unknown):value is string{return typeof value==='string'&&/^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/.test(value)&&!reserved.includes(value)}
export function parseGrowthSpec(raw:unknown):GrowthSpec|null{
 if(!object(raw)||!Array.isArray(raw.flags)||raw.flags.length>100)return null
 const flags:GrowthFlag[]=[]
 for(const item of raw.flags){
  if(!object(item)||!configKey(item.key)||flags.some(flag=>flag.key===item.key)||typeof item.enabled!=='boolean'||typeof item.rollout!=='number'||!Number.isInteger(item.rollout)||item.rollout<0||item.rollout>100||typeof item.salt!=='string'||!/^[A-Za-z0-9_-]{8,64}$/.test(item.salt))return null
  const value=item.value
  if(typeof value!=='boolean'&&(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>1e12)&&(typeof value!=='string'||value.length>1000||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)))return null
  if(!object(item.conditions))return null
  const c=item.conditions,conditions:GrowthConditions={countries:[],languages:[],appVersions:[]}
  for(const key of ['countries','languages','appVersions'] as const){
   const list=c[key]
   if(!Array.isArray(list)||list.length>10||list.some(entry=>typeof entry!=='string'||entry.length>64||entry.trim()!==entry||!entry||/[\x00-\x1f\x7f]/.test(entry)))return null
   const normalized:string[]=list.map(entry=>key==='countries'?entry.toUpperCase():key==='languages'?entry.toLowerCase():entry)
   if(new Set(normalized).size!==normalized.length||(key==='countries'&&normalized.some(entry=>!/^[A-Z]{2}$/.test(entry)))||(key==='languages'&&normalized.some(entry=>!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(entry))))return null
   conditions[key]=normalized
  }
  flags.push({key:item.key,value:value as ConfigValue,enabled:item.enabled,rollout:item.rollout,salt:item.salt,conditions})
 }
 if(new TextEncoder().encode(JSON.stringify({flags})).byteLength>250000)return null
 return {flags}
}
export function parsePublishedConfig(raw:unknown):PublishedConfig|null{
 if(!object(raw)||raw.schemaVersion!==1||typeof raw.projectId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(raw.projectId)||typeof raw.version!=='number'||!Number.isSafeInteger(raw.version)||raw.version<1||typeof raw.publishedAt!=='string'||!Number.isFinite(Date.parse(raw.publishedAt)))return null
 const spec=parseGrowthSpec(raw);return spec?{schemaVersion:1,projectId:raw.projectId,version:raw.version,publishedAt:raw.publishedAt,...spec}:null
}
/** Stable public cohort bucket, not a security/authorization primitive. */
export function rolloutBucket(project:string,key:string,salt:string,subject:string):number{
 let hash=2166136261
 for(const value of [project,key,salt,subject]){for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619)}hash^=0;hash=Math.imul(hash,16777619)}
 return (hash>>>0)/4294967296*100
}
export function evaluateFlag<T extends ConfigValue>(snapshot:PublishedConfig,key:string,fallback:T,context:ConfigContext={},subject?:string):ConfigResult<T>{
 const defaultValue=fallback as unknown as ConfigResult<T>
 const flag=snapshot.flags.find(item=>item.key===key)
 if(!flag||!flag.enabled||typeof flag.value!==typeof fallback||flag.rollout===0)return defaultValue
 const c=flag.conditions,language=context.language?.toLowerCase()
 if(c.countries.length&&!c.countries.includes(context.country?.toUpperCase()??''))return defaultValue
 if(c.languages.length&&!c.languages.some(value=>language===value||language?.startsWith(value+'-')))return defaultValue
 if(c.appVersions.length&&!c.appVersions.includes(context.appVersion??''))return defaultValue
 if(flag.rollout<100&&(!subject||subject.length>256||rolloutBucket(snapshot.projectId,flag.key,flag.salt,subject)>=flag.rollout))return defaultValue
 return flag.value as ConfigResult<T>
}

export function growthTimestamp(value:unknown):value is string{
 if(typeof value!=='string')return false;const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);if(!match)return false
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]),offset=match[7]!;if(year<2000||month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate()||Number(match[4])>23||Number(match[5])>59||Number(match[6]??0)>59)return false
 if(offset!=='Z'&&(Number(offset.slice(1,3))>14||Number(offset.slice(4))>59||Number(offset.slice(1,3))===14&&Number(offset.slice(4))!==0))return false;return Number.isFinite(Date.parse(value))
}
