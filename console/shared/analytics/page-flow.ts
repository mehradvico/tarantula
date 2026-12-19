export interface FlowStartPage{page:string;visits:number;users:number}
export interface FlowBranch{kind:'page'|'entry'|'exit'|'pending'|'ambiguous'|'other';page:string|null;visits:number}
export interface PageFlowReport{days:7|30;snapshotAt:string;trail:string[];pages:FlowStartPage[];stats:{visits:number;users:number;timedVisits:number;uncertainTimingVisits:number;averageActiveSeconds:number|null;medianActiveSeconds:number|null};incoming:FlowBranch[];outgoing:FlowBranch[]}
export function flowPath(value:unknown):value is string{return typeof value==='string'&&value.length>0&&value.length<=500&&value.startsWith('/')&&!value.startsWith('//')&&!/[?#\\\x00-\x1f\x7f]/.test(value)}
export function validPageFlow(value:unknown):value is PageFlowReport{
 const row=value as PageFlowReport|undefined,count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
 if(!row||![7,30].includes(row.days)||typeof row.snapshotAt!=='string'||!Number.isFinite(Date.parse(row.snapshotAt))||!Array.isArray(row.trail)||row.trail.length>6||!row.trail.every(flowPath)||!Array.isArray(row.pages)||row.pages.length>50||!row.stats)return false;
 if(row.pages.some(item=>!item||!flowPath(item.page)||!count(item.visits)||!count(item.users)||item.users>item.visits)||!count(row.stats.visits)||!count(row.stats.users)||!count(row.stats.timedVisits)||!count(row.stats.uncertainTimingVisits)||row.stats.users>row.stats.visits||row.stats.timedVisits>row.stats.visits||row.stats.uncertainTimingVisits>row.stats.visits-row.stats.timedVisits)return false;
 for(const duration of [row.stats.averageActiveSeconds,row.stats.medianActiveSeconds])if(duration!==null&&(typeof duration!=='number'||!Number.isFinite(duration)||duration<0||duration>86400))return false;
 if((row.stats.timedVisits===0)!==(row.stats.averageActiveSeconds===null)|| (row.stats.timedVisits===0)!==(row.stats.medianActiveSeconds===null))return false;
 for(const [key,kinds] of [['incoming',['page','entry','ambiguous','other']],['outgoing',['page','exit','pending','ambiguous','other']]] as const){
  const branches=row[key];if(!Array.isArray(branches)||branches.length>16||branches.some(branch=>!branch||!(kinds as readonly string[]).includes(branch.kind)||!count(branch.visits)||branch.visits===0||(branch.kind==='page'?!flowPath(branch.page):branch.page!==null)))return false;
  if(new Set(branches.map(branch=>branch.kind+':'+branch.page)).size!==branches.length||branches.reduce((sum,branch)=>sum+branch.visits,0)!==row.stats.visits)return false;
 }
 return true;
}
