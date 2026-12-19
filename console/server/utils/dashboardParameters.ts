import type {SavedDashboard} from '../../shared/dashboards/definition.ts'
import {parseExploreQuery,type ExploreQuery,type ExploreFilter} from '../../shared/reports/exploration.ts'
import {biNumber} from '../../shared/bi/arithmetic.ts'
export function dashboardFilters(board:SavedDashboard,cardId:string,values:Record<string,string>={}):ExploreFilter[]{
 const parameters=board.spec.parameters??[],invalid=()=>createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'})
 if(Object.keys(values).some(id=>!parameters.some(parameter=>parameter.id===id)))throw invalid()
 const filters:ExploreFilter[]=[]
 for(const parameter of parameters){const value=Object.hasOwn(values,parameter.id)?values[parameter.id]!:parameter.defaultValue;if(value==='')continue;if(typeof value!=='string'||value.length>200||/[\x00-\x1f\x7f]/.test(value))throw invalid()
  if(parameter.type==='number'){try{biNumber(value)}catch{throw invalid()}}
  if(parameter.type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value))throw invalid()
  if(parameter.cards.includes(cardId))filters.push({field:parameter.field,operator:parameter.operator,value})
 }return filters
}
export function applyDashboardParameters(board:SavedDashboard,cardId:string,query:ExploreQuery,values:Record<string,string>={}):ExploreQuery{
 const parsed=parseExploreQuery({...query,filters:[...query.filters,...dashboardFilters(board,cardId,values)]});if(!parsed)throw createError({statusCode:400,statusMessage:'dashboard_parameter_invalid'});return parsed
}
