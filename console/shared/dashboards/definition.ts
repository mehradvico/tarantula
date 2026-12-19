import type {BiKind,BiTable} from '../bi/types.ts'
import type {ExploreTable,Visualization} from '../reports/exploration.ts'
export interface DashboardCard{id:string;reportId:string;title:string;tabId?:string;kind?:Exclude<BiKind,'dashboard'>}
export interface DashboardTab{id:string;label:string}
export interface DashboardParameter{id:string;label:string;field:string;operator:'eq'|'neq'|'contains'|'gte'|'lte';type:'text'|'number'|'date';defaultValue:string;cards:string[]}
export interface DashboardSpec{days:7|30|90;columns:1|2|3;cards:DashboardCard[];tabs?:DashboardTab[];parameters?:DashboardParameter[]}
export interface DashboardRevision{version:number;name:string;spec:DashboardSpec;updatedAt:string}
export interface SavedDashboard extends DashboardRevision{id:string;createdAt:string;ownerUid?:number;folderId?:string|null;history?:DashboardRevision[]}
export interface DashboardCardResult extends DashboardCard{table?:ExploreTable;biTable?:BiTable;visualization?:Visualization;error?:string}
export interface DashboardResult{id:string;name:string;version:number;days:7|30|90;columns:1|2|3;cards:DashboardCardResult[];generatedAt:string;tabs?:DashboardTab[];parameters?:DashboardParameter[]}
export const dashboardName=(value:unknown):value is string=>typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=60&&!/[<>\x00-\x1f\x7f]/.test(value)
export function defaultDashboardSpec():DashboardSpec{return {days:7,columns:2,cards:[]}}
export function parseDashboardSpec(raw:unknown):DashboardSpec|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;const b=raw as Record<string,unknown>
 if(typeof b.days!=='number'||![7,30,90].includes(b.days)||typeof b.columns!=='number'||![1,2,3].includes(b.columns)||!Array.isArray(b.cards)||!b.cards.length||b.cards.length>12)return null
 const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v),tabs:DashboardTab[]=[],parameters:DashboardParameter[]=[],cards:DashboardCard[]=[]
 if(b.tabs!==undefined){if(!Array.isArray(b.tabs)||b.tabs.length>4)return null;for(const item of b.tabs){if(!item||typeof item!=='object'||!id(item.id)||!dashboardName(item.label)||tabs.some(tab=>tab.id===item.id))return null;tabs.push({id:item.id,label:item.label})}}
 for(const row of b.cards){if(!row||typeof row!=='object'||Array.isArray(row)||!id(row.id)||!id(row.reportId)||row.kind!==undefined&&!['explore','model','sql','report'].includes(row.kind)||!dashboardName(row.title)||cards.some(card=>card.id===row.id)||row.tabId!==undefined&&!tabs.some(tab=>tab.id===row.tabId))return null;cards.push({id:row.id,reportId:row.reportId,title:row.title,...(row.kind?{kind:row.kind}:{}),...(row.tabId!==undefined?{tabId:row.tabId}:{})})}
 if(b.parameters!==undefined){if(!Array.isArray(b.parameters)||b.parameters.length>5)return null
  for(const item of b.parameters){if(!item||typeof item!=='object'||!id(item.id)||!dashboardName(item.label)||typeof item.field!=='string'||!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(item.field)||!['eq','neq','contains','gte','lte'].includes(item.operator)||!['text','number','date'].includes(item.type)||typeof item.defaultValue!=='string'||item.defaultValue.length>200||/[\x00-\x1f\x7f]/.test(item.defaultValue)||!Array.isArray(item.cards)||!item.cards.length||item.cards.length>12||item.cards.some((card:unknown)=>!cards.some(row=>row.id===card))||new Set(item.cards).size!==item.cards.length||parameters.some(parameter=>parameter.id===item.id))return null;parameters.push({id:item.id,label:item.label,field:item.field,operator:item.operator,type:item.type,defaultValue:item.defaultValue,cards:[...item.cards]})}
 }
 return {days:b.days as 7|30|90,columns:b.columns as 1|2|3,cards,...(b.tabs!==undefined?{tabs}:{}),...(b.parameters!==undefined?{parameters}:{})}
}
