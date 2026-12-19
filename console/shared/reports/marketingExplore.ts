import {parseExploreQuery,type ExploreQuery,type ExploreTable} from './exploration.ts'
import type {AdSpendRow,MarketingReport} from '../marketing/contracts.ts'
import type {ReportRow} from './view.ts'
import {marketingExploreDatasets,marketingMoneyMeasures} from './marketingDatasets.ts'
import {tehranDay,shiftDay} from '../marketing/analytics.ts'
import {sumExploreNumbers} from './numbers.ts'
export function marketingExploreRange(query:ExploreQuery,at=new Date()):{from:string;to:string}{const to=query.to??tehranDay(at.toISOString()),from=query.from??shiftDay(to,-query.days+1);return {from,to}}
export function marketingExploreBucket(day:string,groupBy:ExploreQuery['groupBy']):string{if(groupBy==='month')return day.slice(0,7)+'-01';if(groupBy==='week')return shiftDay(day,-((new Date(day+'T00:00:00Z').getUTCDay()+1)%7));return day}
const normal=(value:string)=>value.replaceAll('ي','ی').replaceAll('ك','ک').toLowerCase()
/** Input report must already be authorized, server-attributed and scoped to this range. No identity or payment IDs leave this adapter. */
export function aggregateMarketingExplore(query:ExploreQuery,input:{report?:MarketingReport;spend?:AdSpendRow[];truncated:boolean;generatedAt:string},at=new Date()):ExploreTable {
 const canonical=parseExploreQuery(query);if(!canonical)throw Error('invalid_bi_query');query=canonical
 const dataset=marketingExploreDatasets.find(item=>item.id===query.dataset);if(!dataset)throw Error('invalid_bi_query')
 const range=marketingExploreRange(query,at),dimensions=new Set(dataset.dimensions.map(field=>field.id)),money=marketingMoneyMeasures
 type Fact={day:string;fields:Record<string,string>;values:Record<string,number|null>}
 const facts:Fact[]=[]
 if(query.dataset==='marketing_spend'){
  if(input.spend===undefined||!input.spend.some(row=>row.date>=range.from&&row.date<=range.to))throw Error('marketing_spend_unavailable')
  for(const row of input.spend)if(row.date>=range.from&&row.date<=range.to)facts.push({day:row.date,fields:Object.fromEntries(dataset.dimensions.filter(field=>field.id!=='day').map(field=>[field.id,String(row[field.id as keyof AdSpendRow]??'unknown')])),values:{impressions:row.impressions,clicks:row.clicks,cost:row.cost}})
 }else{
  const report=input.report;if(!report)throw Error('marketing_source_unavailable')
  const required=query.dataset==='marketing_sessions'?['sessions']:['commerce']
  if(required.some(id=>!report.quality.sources.some(source=>source.id===id&&source.available)))throw Error('marketing_source_unavailable')
  if(query.dataset==='marketing_sessions')for(const row of report.details.sessions){const day=tehranDay(row.startedAt);if(day<range.from||day>range.to)continue;facts.push({day,fields:Object.fromEntries(dataset.dimensions.filter(field=>field.id!=='day').map(field=>[field.id,String(row[field.id as keyof typeof row]??'unknown')])),values:{sessions:1}})}
  else for(const row of report.details.conversions){const day=tehranDay(row.paidAt);if(day<range.from||day>range.to)continue;facts.push({day,fields:Object.fromEntries(dataset.dimensions.filter(field=>field.id!=='day').map(field=>[field.id,String(row[field.id as keyof typeof row]??'unknown')])),values:{purchases:row.type==='purchase'?1:0,bookings:row.type==='booking_paid'?1:0,conversions:1,netRevenue:input.truncated?null:row.netRevenue,refund:input.truncated?null:row.refund,contribution:input.truncated?null:row.contribution}})}
 }
 const filters=query.filters.filter(filter=>dimensions.has(filter.field)),measureFilters=query.filters.filter(filter=>!dimensions.has(filter.field)),groups=new Map<string,{dims:Record<string,string>;values:Record<string,(number|null)[]>}>()
 for(const fact of facts){if(!filters.every(filter=>{const value=normal(filter.field==='day'?fact.day:fact.fields[filter.field]??'unknown'),expected=normal(filter.value);return filter.operator==='eq'?value===expected:filter.operator==='neq'?value!==expected:value.includes(expected)}))continue
  const dims=Object.fromEntries(query.dimensions.map(id=>[id,id==='day'?marketingExploreBucket(fact.day,query.groupBy):fact.fields[id]??'unknown'])),key=JSON.stringify(query.dimensions.map(id=>dims[id]));let group=groups.get(key);if(!group){group={dims,values:Object.fromEntries(query.measures.map(id=>[id,[]]))};groups.set(key,group)}for(const id of query.measures)group.values[id]!.push(fact.values[id]??null)
 }
 if(query.dataset==='marketing_spend'&&!groups.size)throw Error('marketing_spend_unavailable')
 if(!query.dimensions.length&&!groups.size)groups.set('[]',{dims:{},values:Object.fromEntries(query.measures.map(id=>[id,input.truncated&&money.has(id)?[null]:[]]))})
 const rows:ReportRow[]=[...groups.values()].map(group=>({...group.dims,...Object.fromEntries(query.measures.map(id=>{const value=sumExploreNumbers(group.values[id]!);if(value===null&&!money.has(id))throw Error('marketing_source_invalid');return [id,value]}))})).filter(row=>measureFilters.every(filter=>{const value=row[filter.field];if(typeof value!=='number')return false;const expected=Number(filter.value);return filter.operator==='eq'?value===expected:filter.operator==='gte'?value>=expected:value<=expected}))
 rows.sort((a,b)=>{const left=a[query.sortBy],right=b[query.sortBy];if(left===null||left===undefined)return right===null||right===undefined?0:1;if(right===null||right===undefined)return -1;const compare=typeof left==='number'&&typeof right==='number'?left-right:String(left).localeCompare(String(right));if(compare)return query.descending?-compare:compare;return JSON.stringify(query.dimensions.map(id=>a[id])).localeCompare(JSON.stringify(query.dimensions.map(id=>b[id])))})
 return {query,columns:[...query.dimensions,...query.measures].map(id=>dataset.dimensions.concat(dataset.measures).find(field=>field.id===id)!),rows:rows.slice(0,query.limit),truncated:input.truncated||rows.length>query.limit,generatedAt:input.generatedAt}
}


