import {configKey,rolloutBucket,parseGrowthSpec,growthTimestamp,type ConfigContext,type GrowthConditions} from './config.ts'
export interface ExperimentVariant{key:string;weight:number}
export interface Experiment{key:string;name:string;enabled:boolean;salt:string;goal:string;conditions:GrowthConditions;variants:ExperimentVariant[];endsAt?:string;windowHours?:number;minimumSubjects?:number}
export interface ExperimentSpec{experiments:Experiment[]}
export interface ExperimentSnapshot extends ExperimentSpec{schemaVersion:1;projectId:string;version:number;publishedAt:string}
const object=(raw:unknown):raw is Record<string,unknown>=>!!raw&&typeof raw==='object'&&!Array.isArray(raw)
export function parseExperimentSpec(raw:unknown):ExperimentSpec|null{
 if(!object(raw)||!Array.isArray(raw.experiments)||raw.experiments.length>20)return null;const experiments:Experiment[]=[]
 for(const item of raw.experiments){if(!object(item)||!configKey(item.key)||experiments.some(experiment=>experiment.key===item.key)||typeof item.name!=='string'||!item.name.trim()||item.name.length>80||/[<>\x00-\x1f\x7f]/.test(item.name)||typeof item.enabled!=='boolean'||(typeof item.goal!=='string'||item.goal.length>64||!/^\$?[A-Za-z][A-Za-z0-9_.:\-]*$/.test(item.goal)||['$heartbeat','$page_engagement','experiment_exposure','in_app_impression','in_app_click','in_app_dismiss'].includes(item.goal))||!Array.isArray(item.variants)||item.variants.length<2||item.variants.length>4)return null
  if(item.endsAt!==undefined&&(!growthTimestamp(item.endsAt))||item.windowHours!==undefined&&(!Number.isInteger(item.windowHours)||Number(item.windowHours)<1||Number(item.windowHours)>168)||item.minimumSubjects!==undefined&&(!Number.isInteger(item.minimumSubjects)||Number(item.minimumSubjects)<100||Number(item.minimumSubjects)>1000000))return null
  const target=parseGrowthSpec({flags:[{key:item.key,value:true,enabled:item.enabled,rollout:100,salt:item.salt,conditions:item.conditions}]});if(!target)return null
  const variants:ExperimentVariant[]=[];for(const variant of item.variants){if(!object(variant)||!configKey(variant.key)||variants.some(row=>row.key===variant.key)||!Number.isInteger(variant.weight)||Number(variant.weight)<1||Number(variant.weight)>99)return null;variants.push({key:variant.key,weight:Number(variant.weight)})}if(variants.reduce((sum,variant)=>sum+variant.weight,0)!==100)return null
  experiments.push({key:item.key,name:item.name.trim(),enabled:item.enabled,salt:target.flags[0]!.salt,goal:item.goal,conditions:target.flags[0]!.conditions,variants,...(item.endsAt?{endsAt:item.endsAt as string}:{}),...(item.windowHours!==undefined?{windowHours:Number(item.windowHours)}:{}),...(item.minimumSubjects!==undefined?{minimumSubjects:Number(item.minimumSubjects)}:{})})
 }if(new TextEncoder().encode(JSON.stringify({experiments})).length>60000)return null;return {experiments}
}
export function parseExperimentSnapshot(raw:unknown):ExperimentSnapshot|null{
 if(!object(raw)||raw.schemaVersion!==1||typeof raw.projectId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(raw.projectId)||!Number.isSafeInteger(raw.version)||Number(raw.version)<1||typeof raw.publishedAt!=='string'||!Number.isFinite(Date.parse(raw.publishedAt)))return null;const spec=parseExperimentSpec(raw);return spec?{...spec,schemaVersion:1,projectId:raw.projectId,version:Number(raw.version),publishedAt:raw.publishedAt}:null
}
export function experimentVariant(snapshot:ExperimentSnapshot,key:string,subject:string|undefined,context:ConfigContext={},now=Date.now()):string|null{
 if(!subject||subject.length>256)return null;const experiment=snapshot.experiments.find(item=>item.key===key);if(!experiment?.enabled||experiment.endsAt&&now>=Date.parse(experiment.endsAt))return null
 const conditions=experiment.conditions,language=context.language?.toLowerCase()
 if(conditions.countries.length&&!conditions.countries.includes(context.country?.toUpperCase()??'')||conditions.languages.length&&!conditions.languages.some(value=>language===value||language?.startsWith(value+'-'))||conditions.appVersions.length&&!conditions.appVersions.includes(context.appVersion??''))return null
 const bucket=rolloutBucket(snapshot.projectId,key,experiment.salt+':'+snapshot.version,subject);let edge=0;for(const variant of experiment.variants){edge+=variant.weight;if(bucket<edge)return variant.key}return null
}
