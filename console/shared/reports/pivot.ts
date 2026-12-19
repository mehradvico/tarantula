import {exploreMeasureAdditive,marketingMoneyMeasures,isMarketingExploreDataset} from './marketingDatasets.ts'
import {sumExploreNumbers} from './numbers.ts'
import type {ExploreTable} from './exploration.ts'
export interface ExplorePivotSpec {rows:string[];columns:string[];measures:string[]}
export interface ExplorePivotResult {columns:{key:string;values:string[]}[];rows:{key:string;values:string[];subtotal:boolean;cells:Record<string,Record<string,number|null>>;totals:Record<string,number|null>}[];totals:Record<string,number|null>;nonAdditive:string[];truncated:boolean}
/** Distinct counts cannot be reconstructed by summing aggregate rows. Preserve a single exact cell; suppress ambiguous totals. */
export function buildExplorePivot(table:ExploreTable,spec:ExplorePivotSpec):ExplorePivotResult {
 const dims=table.query.dimensions,metrics=table.query.measures
 if(spec.rows.length>3||spec.columns.length>2||!spec.measures.length||spec.measures.length>4||table.rows.length>1000||new Set([...spec.rows,...spec.columns]).size!==spec.rows.length+spec.columns.length||spec.rows.concat(spec.columns).some(id=>!dims.includes(id))||spec.measures.some(id=>!metrics.includes(id))||new Set(spec.measures).size!==spec.measures.length)throw Error('pivot_invalid')
 const additive=new Set(spec.measures.filter(id=>exploreMeasureAdditive(table.query.dataset,id)))
 type Acc={count:number;values:Record<string,number|null>}
 const fresh=():Acc=>({count:0,values:Object.fromEntries(spec.measures.map(id=>[id,0]))})
 const add=(acc:Acc,row:ExploreTable['rows'][number])=>{acc.count++;for(const id of spec.measures){const value=row[id];const money=isMarketingExploreDataset(table.query.dataset)&&marketingMoneyMeasures.has(id);if(money?(value!==null&&(typeof value!=='number'||!Number.isFinite(value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)):(typeof value!=='number'||!Number.isSafeInteger(value)||value<0))throw Error('pivot_invalid');if(acc.values[id]===null)continue;if(value===null){acc.values[id]=null;continue}if(!additive.has(id)&&acc.count>1){acc.values[id]=null;continue}const next=sumExploreNumbers([acc.values[id]??0,value as number]);acc.values[id]=!table.truncated?next:null}}
 const result:ExplorePivotResult={columns:[],rows:[],totals:{},nonAdditive:spec.measures.filter(id=>!additive.has(id)),truncated:table.truncated}
 const columns=new Map<string,string[]>(),groups=new Map<string,{values:string[];subtotal:boolean;cells:Map<string,Acc>;total:Acc}>(),total=fresh()
 for(const row of table.rows){const rv=spec.rows.map(id=>String(row[id]??'')),cv=spec.columns.map(id=>String(row[id]??'')),ck=JSON.stringify(cv);columns.set(ck,cv);if(columns.size*spec.measures.length>24)throw Error('pivot_too_wide')
  const paths=[{values:rv,subtotal:false},...rv.slice(0,-1).map((_,index)=>({values:rv.slice(0,index+1),subtotal:true}))]
  for(const path of paths){const rk=JSON.stringify([path.subtotal,path.values]);let group=groups.get(rk);if(!group){group={...path,cells:new Map(),total:fresh()};groups.set(rk,group)}let cell=group.cells.get(ck);if(!cell){cell=fresh();group.cells.set(ck,cell)}add(cell,row);add(group.total,row)}add(total,row)
 }
 result.columns=[...columns].sort(([a],[b])=>a.localeCompare(b)).map(([key,values])=>({key,values}));result.rows=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([key,group])=>({key,values:group.values,subtotal:group.subtotal,cells:Object.fromEntries([...group.cells].map(([ck,cell])=>[ck,cell.values])),totals:group.total.values}));result.totals=table.truncated?Object.fromEntries(spec.measures.map(id=>[id,null])):total.values
 return result
}


