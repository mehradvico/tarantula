import {marketingExploreDatasets,isMarketingExploreDataset,marketingMoneyMeasures} from './marketingDatasets.ts'
import type {ReportColumn,ReportRow} from './view.ts'
export interface ExploreFilter {field:string;operator:string;value:string}
export interface ExploreQuery {dataset:string;days:7|30|90;dimensions:string[];measures:string[];filters:ExploreFilter[];sortBy:string;descending:boolean;limit:number;from?:string;to?:string;groupBy?:'day'|'week'|'month'}
export interface Visualization {kind:'table'|'bar'|'line'|'area'|'pie'|'funnel'|'map'|'metric'|'scatter';measure:string}
export interface ExploreDataset {id:string;label:string;description:string;dimensions:ReportColumn[];measures:ReportColumn[]}
export interface ExploreTable {query:ExploreQuery;columns:ReportColumn[];rows:ReportRow[];truncated:boolean;generatedAt:string}
const fields:Record<string,{dimensions:Record<string,ReportColumn['type']>;measures:string[]}>= {
 events:{dimensions:{day:'date',event:'text',page:'path',referrer:'text',country:'text'},measures:['events','users','sessions','page_views']},
 product_sales:{dimensions:{day:'date',product:'text'},measures:['orders','units']},
 service_bookings:{dimensions:{day:'date',kind:'text',vendor:'text',service:'text',package:'text'},measures:['bookings']},
 ...Object.fromEntries(marketingExploreDatasets.map(dataset=>[dataset.id,{dimensions:Object.fromEntries(dataset.dimensions.map(field=>[field.id,field.type])),measures:dataset.measures.map(field=>field.id)}])),
}
export function defaultExploreQuery(dataset='events'):ExploreQuery {
 const source=Object.hasOwn(fields,dataset)?dataset:'events',measures=fields[source]!.measures.slice(0,2)
 return {dataset:source,days:7,dimensions:['day'],measures,filters:[],sortBy:'day',descending:false,limit:100}
}
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
function validDay(value:string){return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number(value.slice(0,4))>=1&&Number.isFinite(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value}
const digits=(text:string)=>text.replace(/[۰-۹٠-٩]/g,digit=>String(digit.charCodeAt(0)-(digit>='۰'?1776:1632)))
export function parseExploreQuery(raw:unknown):ExploreQuery|null {
 if(!object(raw)||typeof raw.dataset!=='string'||!Object.hasOwn(fields,raw.dataset))return null
 const source=fields[raw.dataset]!,dim=raw.dimensions,metrics=raw.measures,filters=raw.filters
 const custom=raw.from!==undefined&&raw.from!==null||raw.to!==undefined&&raw.to!==null
 if(custom&&(typeof raw.from!=='string'||typeof raw.to!=='string'||!validDay(raw.from)||!validDay(raw.to)||raw.to<raw.from||raw.to==='9999-12-31'||Date.parse(raw.to)-Date.parse(raw.from)>365*86400000))return null
 if(custom&&isMarketingExploreDataset(raw.dataset)&&Date.parse(raw.to as string)-Date.parse(raw.from as string)>335*86400000)return null
 if(raw.groupBy!==undefined&&raw.groupBy!==null&&(typeof raw.groupBy!=='string'||!['day','week','month'].includes(raw.groupBy)))return null
 if(![7,30,90].includes(Number(raw.days))||typeof raw.days!=='number'||!Array.isArray(dim)||dim.length>5||new Set(dim).size!==dim.length||dim.some(id=>typeof id!=='string'||!Object.hasOwn(source.dimensions,id)))return null
 if(!Array.isArray(metrics)||!metrics.length||metrics.length>4||new Set(metrics).size!==metrics.length||metrics.some(id=>typeof id!=='string'||!source.measures.includes(id)))return null
 if(!Array.isArray(filters)||filters.length>5||typeof raw.descending!=='boolean'||!Number.isInteger(raw.limit)||Number(raw.limit)<1||Number(raw.limit)>1000)return null
 const sort=raw.sortBy??metrics[0]
 if(typeof sort!=='string'||![...dim,...metrics].includes(sort))return null
 const parsed:ExploreFilter[]=[]
 for(const filter of filters){
  if(!object(filter)||typeof filter.field!=='string'||typeof filter.operator!=='string'||typeof filter.value!=='string'||filter.value.length>200||/[\x00-\x1f\x7f-\x9f]/.test(filter.value))return null
  let value=filter.value
  if(Object.hasOwn(source.dimensions,filter.field)){
   if(!['eq','neq','contains'].includes(filter.operator)||(filter.operator==='contains'&&!value.trim()))return null
   if(source.dimensions[filter.field]==='date'&&(!['eq','neq'].includes(filter.operator)||!validDay(value)))return null
  }else{
   value=digits(value)
   const numeric=isMarketingExploreDataset(raw.dataset)&&marketingMoneyMeasures.has(filter.field)?/^-?\d+(?:\.\d{1,12})?$/:/^\d+$/
   if(!metrics.includes(filter.field)||!['eq','gte','lte'].includes(filter.operator)||!numeric.test(value)||!Number.isFinite(Number(value))||Math.abs(Number(value))>1e12)return null
   value=String(Number(value))
  }
  parsed.push({field:filter.field,operator:filter.operator,value})
 }
 return {dataset:raw.dataset,days:raw.days as 7|30|90,dimensions:[...dim],measures:[...metrics],filters:parsed,sortBy:sort,descending:raw.descending,limit:Number(raw.limit),...(custom?{from:raw.from as string,to:raw.to as string}:{}),...(raw.groupBy!==undefined&&raw.groupBy!==null?{groupBy:raw.groupBy as 'day'|'week'|'month'}:{})}
}
export function parseVisualization(raw:unknown,query:ExploreQuery):Visualization|null {
 if(!object(raw)||typeof raw.kind!=='string'||!['table','bar','line','area','pie','funnel','map','metric','scatter'].includes(raw.kind)||typeof raw.measure!=='string'||!query.measures.includes(raw.measure))return null
 if(raw.kind==='scatter'&&query.measures.length<2)return null
 if(raw.kind==='metric'?query.dimensions.length!==0:raw.kind!=='table'&&(query.dimensions.length!==1||(['line','area'].includes(raw.kind)&&query.dimensions[0]!=='day')||(raw.kind==='map'&&query.dimensions[0]!=='country')))return null
 return {kind:raw.kind as Visualization['kind'],measure:raw.measure}
}
export function parseBiCatalog(raw:unknown):ExploreDataset[] {
 if(!object(raw)||raw.schemaVersion!==1||!Array.isArray(raw.datasets)||!raw.datasets.length||raw.datasets.length>6)throw Error('invalid_bi_response')
 const seen=new Set<string>()
 return raw.datasets.map(item=>{
  if(!object(item)||typeof item.id!=='string'||!Object.hasOwn(fields,item.id)||seen.has(item.id)||typeof item.label!=='string'||typeof item.description!=='string'||item.label.length>200||item.description.length>1000)throw Error('invalid_bi_response')
  seen.add(item.id);const spec=fields[item.id]!
  const columns=(rawFields:unknown,expected:Record<string,ReportColumn['type']>):ReportColumn[]=>{
   if(!Array.isArray(rawFields)||rawFields.length!==Object.keys(expected).length)throw Error('invalid_bi_response')
   const found=new Set<string>()
   return rawFields.map(field=>{
    if(!object(field)||typeof field.id!=='string'||!Object.hasOwn(expected,field.id)||found.has(field.id)||field.type!==expected[field.id]||typeof field.label!=='string'||!field.label||field.label.length>200)throw Error('invalid_bi_response')
    found.add(field.id);return {id:field.id,label:field.label,type:field.type as ReportColumn['type']}
   })
  }
  return {id:item.id,label:item.label,description:item.description,dimensions:columns(item.dimensions,spec.dimensions),measures:columns(item.measures,Object.fromEntries(spec.measures.map(id=>[id,'number']))) }
 })
}
export function flattenBiReport(query:ExploreQuery,payload:unknown):ExploreTable {
 const canonical=parseExploreQuery(query),fail=()=>{throw Error('invalid_bi_response')}
 if(!canonical||!object(payload))return fail()
 const returned=parseExploreQuery(payload.query)
 if(!returned||JSON.stringify(returned)!==JSON.stringify(canonical)||!Array.isArray(payload.columns)||!Array.isArray(payload.rows)||payload.rows.length>query.limit||typeof payload.truncated!=='boolean'||typeof payload.generatedAt!=='string'||!Number.isFinite(Date.parse(payload.generatedAt)))return fail()
 const source=fields[query.dataset]!,ids=[...query.dimensions,...query.measures]
 if(payload.columns.length!==ids.length)return fail()
 const columns:ReportColumn[]=payload.columns.map((column,index)=>{
  const id=ids[index]!,type=Object.hasOwn(source.dimensions,id)?source.dimensions[id]!:'number'
  if(!object(column)||column.id!==id||column.type!==type||typeof column.label!=='string'||!column.label||column.label.length>200)return fail()
  return {id,label:column.label,type}
 })
 const rows:ReportRow[]=payload.rows.map(row=>{
  if(!object(row)||!object(row.dimensions)||!object(row.measures))return fail()
  const dimensions=row.dimensions,measures=row.measures
  return Object.fromEntries(columns.map(column=>{
   const value=column.type==='number'?measures[column.id]:dimensions[column.id]
   const money=isMarketingExploreDataset(query.dataset)&&marketingMoneyMeasures.has(column.id)
   if(column.type==='number'?(money?(value!==null&&(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)):(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)):(typeof value!=='string'||value.length>4096||(column.type==='date'&&!validDay(value))))return fail()
   return [column.id,value as string|number|null]
  }))
 })
 return {query:canonical,columns,rows,truncated:payload.truncated,generatedAt:payload.generatedAt}
}




