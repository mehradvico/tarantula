export interface GrowthCounts{variant:string;subjects:number;conversions:number;immature:number;contaminated:number}
export function wilson(success:number,total:number,z=1.95996398454005):[number,number]|null{
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(success)||total<=0||success<0||success>total)return null
 const p=success/total,z2=z*z,center=(p+z2/(2*total))/(1+z2/total),radius=z*Math.sqrt(p*(1-p)/total+z2/(4*total*total))/(1+z2/total);return [Math.max(0,center-radius),Math.min(1,center+radius)]
}
export function differenceInterval(a:GrowthCounts,b:GrowthCounts,comparisons=1):[number,number]|null{
 const z=[0,1.95996398454005,2.24140272760495,2.39397979981851][comparisons];if(!z)return null
 const ia=wilson(a.conversions,a.subjects,z),ib=wilson(b.conversions,b.subjects,z);if(!ia||!ib)return null
 const pa=a.conversions/a.subjects,pb=b.conversions/b.subjects,difference=pa-pb
 return [Math.max(-1,difference-Math.hypot(pa-ia[0],ib[1]-pb)),Math.min(1,difference+Math.hypot(ia[1]-pa,pb-ib[0]))]
}
// erfc approximation (absolute error <1.5e-7), sufficient for the diagnostic SRM threshold, not a conversion p-value.
function erfc(x:number){const t=1/(1+.3275911*x),p=(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t;return p*Math.exp(-x*x)}
export function sampleRatioP(observed:number[],weights:number[]):number|null{
 const total=observed.reduce((a,b)=>a+b,0);if(observed.length<2||observed.length>4||weights.length!==observed.length||weights.reduce((a,b)=>a+b,0)!==100||weights.some(weight=>weight<=0)||total<=0||observed.some(value=>!Number.isSafeInteger(value)||value<0)||weights.some(weight=>total*weight/100<5))return null
 const chi=observed.reduce((sum,value,index)=>sum+(value-total*weights[index]!/100)**2/(total*weights[index]!/100),0),x=chi/2,df=observed.length-1
 return Math.max(0,Math.min(1,df===1?erfc(Math.sqrt(x)):df===2?Math.exp(-x):erfc(Math.sqrt(x))+2*Math.sqrt(x/Math.PI)*Math.exp(-x)))
}
export function summarizeExperiment(rows:GrowthCounts[],variants:{key:string;weight:number}[],options:{endsAt?:string;publishedAt:string;generatedAt:string;days:number;windowHours:number;minimumSubjects:number}){
 const data=variants.map(variant=>({...variant,...(rows.find(row=>row.variant===variant.key)??{variant:variant.key,subjects:0,conversions:0,immature:0,contaminated:0})})),control=data[0]!,contaminated=rows.reduce((sum,row)=>sum+row.contaminated,0),immature=rows.reduce((sum,row)=>sum+row.immature,0)
 const p=sampleRatioP(data.map(row=>row.subjects+row.immature),variants.map(row=>row.weight)),now=Date.parse(options.generatedAt),complete=!!options.endsAt&&Number.isFinite(Date.parse(options.endsAt))&&now>=Date.parse(options.endsAt)+options.windowHours*3600000&&now-options.days*86400000<=Date.parse(options.publishedAt)
 const eligible=complete&&immature===0&&contaminated===0&&p!==null&&p>=.01&&data.every(row=>row.subjects>=options.minimumSubjects)
 const comparisons=data.map((row,index)=>({ ...row,rate:row.subjects?row.conversions/row.subjects:null,interval:wilson(row.conversions,row.subjects),difference:index&&control.subjects&&row.subjects?row.conversions/row.subjects-control.conversions/control.subjects:null,liftInterval:index?differenceInterval(row,control,data.length-1):null}))
 // Several treatments can beat control. Never select a single best treatment without pairwise evidence.
 return {rows:comparisons,sampleRatioP:p,contaminated,immature,status:eligible?'fixed_horizon':'exploratory',betterThanControl:eligible?comparisons.filter(row=>row.liftInterval&&row.liftInterval[0]>0).map(row=>row.key):[],control:control.key,confidence:.95,comparisonAdjustment:'Bonferroni',unit:'anonymous_device',matureWindowHours:options.windowHours}
}
