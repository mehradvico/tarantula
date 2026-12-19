import type {ReportRow} from './view.ts'
/** A missing calendar bucket is a gap at the selected grain, not a zero-valued point. */
export function adjacentDateBuckets(previous:string,next:string,groupBy:'day'|'week'|'month'='day'){
 const expected=new Date(previous),actual=Date.parse(next)
 if(!Number.isFinite(expected.getTime())||!Number.isFinite(actual))return false
 if(groupBy==='month')expected.setUTCMonth(expected.getUTCMonth()+1)
 else expected.setUTCDate(expected.getUTCDate()+(groupBy==='week'?7:1))
 return expected.getTime()===actual
}
export function barSeries(rows:ReportRow[],dimension:string,measure:string){
 const selected=rows.slice(0,50),maximum=Math.max(1,...selected.map(row=>Number(row[measure])))
 return selected.map(row=>({label:String(row[dimension]??''),value:Number(row[measure]),ratio:Number(row[measure])/maximum}))
}
export function lineSeries(rows:ReportRow[],dimension:string,measure:string,groupBy:'day'|'week'|'month'='day'){
 const sorted=[...rows].sort((a,b)=>String(a[dimension]).localeCompare(String(b[dimension]))).slice(0,1000)
 if(!sorted.length)return {points:[],paths:[]}
 const times=sorted.map(row=>Date.parse(String(row[dimension])+'T00:00:00Z')),first=times[0]!,last=times.at(-1)!,maximum=Math.max(1,...sorted.map(row=>Number(row[measure])))
 const points=sorted.map((row,i)=>({label:String(row[dimension]),value:Number(row[measure]),x:last===first?300:24+(times[i]!-first)/(last-first)*552,y:156-Number(row[measure])/maximum*136}))
 const paths:string[]=[]
 points.forEach((point,i)=>{
  const coordinates=`${point.x.toFixed(2)},${point.y.toFixed(2)}`
  const previous=new Date(times[i-1]??times[i]!);if(groupBy==='month')previous.setUTCMonth(previous.getUTCMonth()+1);else previous.setUTCDate(previous.getUTCDate()+(groupBy==='week'?7:1));if(i===0||times[i]!==previous.getTime())paths.push('M'+coordinates)
  else paths[paths.length-1]+=' L'+coordinates
 })
 return {points,paths}
}

