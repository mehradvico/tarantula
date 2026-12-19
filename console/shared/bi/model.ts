import {parseExploreQuery,type ExploreFilter} from '../reports/exploration.ts'
import {biField,biId,biName,biObject,type BiModelSpec,type BiTable,type BiColumn,type Cell} from './types.ts'
import {biCompare,biDecimal,biNumber,compileBiExpression} from './arithmetic.ts'
export function parseBiFilters(raw:unknown,max=8):ExploreFilter[]|null{
 if(!Array.isArray(raw)||raw.length>max)return null;const filters:ExploreFilter[]=[]
 for(const item of raw){if(!biObject(item)||!biField(item.field)||typeof item.operator!=='string'||!['eq','neq','contains','gte','lte'].includes(item.operator)||typeof item.value!=='string'||item.value.length>200||/[\x00-\x1f\x7f]/.test(item.value))return null;filters.push({field:item.field,operator:item.operator,value:item.value})}return filters
}
export function parseBiModel(raw:unknown):BiModelSpec|null{
 if(!biObject(raw)||!Array.isArray(raw.inputs)||raw.inputs.length<1||raw.inputs.length>5||!Array.isArray(raw.joins)||raw.joins.length!==raw.inputs.length-1||!Array.isArray(raw.outputs)||!raw.outputs.length||raw.outputs.length>24||typeof raw.sortBy!=='string'||typeof raw.descending!=='boolean'||!Number.isInteger(raw.limit)||Number(raw.limit)<1||Number(raw.limit)>1000)return null
 const inputs:BiModelSpec['inputs']=[],joins:BiModelSpec['joins']=[],outputs:BiModelSpec['outputs']=[],aliases=new Set<string>()
 for(const item of raw.inputs){if(!biObject(item)||!biField(item.alias)||item.alias.length>32||aliases.has(item.alias))return null;aliases.add(item.alias)
  if(item.kind==='query'){const query=parseExploreQuery(item.query);if(!query)return null;inputs.push({alias:item.alias,kind:'query',query})}
  else if(item.kind==='source'&&biId(item.sourceId))inputs.push({alias:item.alias,kind:'source',sourceId:item.sourceId})
  else if(item.kind==='sql'&&biId(item.queryId))inputs.push({alias:item.alias,kind:'sql',queryId:item.queryId});else return null
 }
 const connected=new Set([inputs[0]!.alias])
 for(const item of raw.joins){if(!biObject(item)||typeof item.left!=='string'||!connected.has(item.left)||typeof item.right!=='string'||!aliases.has(item.right)||connected.has(item.right)||!biField(item.leftField)||!biField(item.rightField)||(item.kind!=='left'&&item.kind!=='inner')||item.many!==undefined&&typeof item.many!=='boolean')return null;connected.add(item.right);joins.push({left:item.left,leftField:item.leftField,right:item.right,rightField:item.rightField,kind:item.kind,...(item.many===true?{many:true}:{})})}
 for(const item of raw.outputs){if(!biObject(item)||!biField(item.id)||outputs.some(output=>output.id===item.id)||!biName(item.label)||!Number.isInteger(item.places)||Number(item.places)<0||Number(item.places)>8)return null
  if(typeof item.field==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,31}\.[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(item.field)&&item.expression===undefined)outputs.push({id:item.id,label:item.label,field:item.field,places:Number(item.places)})
  else if(typeof item.expression==='string'&&item.field===undefined){try{compileBiExpression(item.expression)}catch{return null};outputs.push({id:item.id,label:item.label,expression:item.expression,places:Number(item.places)})}else return null
 }
 const filters=parseBiFilters(raw.filters);if(!filters||filters.some(filter=>!outputs.some(output=>output.id===filter.field))||!outputs.some(output=>output.id===raw.sortBy))return null
 const visualization=raw.visualization;if(visualization!==undefined&&(!biObject(visualization)||!['table','bar','line','area','pie','funnel','map','metric','scatter'].includes(String(visualization.kind))||!outputs.some(output=>output.id===visualization.measure)))return null
 return {inputs,joins,outputs,filters,sortBy:raw.sortBy,descending:raw.descending,limit:Number(raw.limit),...(visualization?{visualization:visualization as unknown as NonNullable<BiModelSpec['visualization']>}:{})}
}
export function matchBiFilter(value:Cell,type:BiColumn['type'],filter:ExploreFilter):boolean{
 if(value===null)return false
 if(filter.operator==='contains')return type!=='number'&&value.toLowerCase().includes(filter.value.toLowerCase())
 if(type!=='number'&&filter.operator==='eq')return value===filter.value
 if(type!=='number'&&filter.operator==='neq')return value!==filter.value
 const compare=type==='number'?biCompare(value,filter.value):value.localeCompare(filter.value)
 return filter.operator==='eq'?compare===0:filter.operator==='neq'?compare!==0:filter.operator==='gte'?compare>=0:compare<=0
}
/** Inputs must already be authorized. Incomplete data fails explicitly. Nonunique lookups require explicit bounded one-to-many mode. */
export function evaluateBiModel(raw:BiModelSpec,tables:Map<string,BiTable>,signal?:AbortSignal):BiTable{
 const spec=parseBiModel(raw);if(!spec)throw Error('bi_invalid_model')
 const deadline=Date.now()+2000,check=()=>{if(signal?.aborted||Date.now()>deadline)throw Error('bi_model_budget')};check()
 const columns=new Map<string,BiColumn>(),base=spec.inputs[0]!,first=tables.get(base.alias)
 if(!first)throw Error('bi_source_missing')
 for(const input of spec.inputs){const table=tables.get(input.alias);if(!table||table.rows.length>1000||table.columns.length>64)throw Error('bi_source_invalid');for(const column of table.columns){if(!biField(column.id))throw Error('bi_source_invalid');columns.set(input.alias+'.'+column.id,column)}}
 let rows=first.rows.map(row=>Object.fromEntries(first.columns.map(column=>[base.alias+'.'+column.id,row[column.id]??null])))
 const incomplete=[...tables.values()].some(table=>table.truncated)
 if(incomplete)throw Error('bi_model_incomplete_source')
 for(const join of spec.joins){check();const right=tables.get(join.right)!,leftColumn=columns.get(join.left+'.'+join.leftField),rightColumn=columns.get(join.right+'.'+join.rightField)
  if(!leftColumn||!rightColumn||leftColumn.type!==rightColumn.type)throw Error('bi_join_type')
  const key=(value:Cell)=>value===null?null:leftColumn.type==='number'?(()=>{const n=biNumber(value);return n.n.toString()+'/'+n.d.toString()})():value
  const lookup=new Map<string,Record<string,Cell>[]>()
  for(const row of right.rows){check();const id=key(row[join.rightField]??null);if(id===null)continue;const old=lookup.get(id)??[];if(old.length&&!join.many)throw Error('bi_join_not_unique');old.push(row);lookup.set(id,old)}
  const expanded:Record<string,Cell>[]=[]
  for(const row of rows){check();const id=key(row[join.left+'.'+join.leftField]??null),matches=id===null?[]:lookup.get(id)??[]
   if(!matches.length&&join.kind==='inner')continue
   if(expanded.length+Math.max(1,matches.length)>1000)throw Error('bi_join_expansion_limit')
   for(const matched of matches.length?matches:[undefined])expanded.push({...row,...Object.fromEntries(right.columns.map(column=>[join.right+'.'+column.id,matched?.[column.id]??null]))})
  }
  rows=expanded
 }
 const compiled=spec.outputs.map(output=>{
  if(output.field){const source=columns.get(output.field);if(!source)throw Error('bi_model_field_missing');return {output,column:{...source,id:output.id,label:output.label,additive:!spec.joins.some(join=>join.many)&&output.field.startsWith(base.alias+'.')?source.additive:false},expression:null}}
  const expression=compileBiExpression(output.expression!);if(expression.references.some(field=>columns.get(field)?.type!=='number'))throw Error('bi_model_field_not_numeric')
  return {output,column:{id:output.id,label:output.label,type:'number' as const,additive:false},expression}
 })
 const result:Record<string,Cell>[]=[]
 for(const row of rows){check();const next:Record<string,Cell>=Object.create(null);for(const item of compiled)next[item.output.id]=item.expression?biDecimal(item.expression.evaluate(field=>row[field]??null),item.output.places):row[item.output.field!]??null
  if(spec.filters.every(filter=>matchBiFilter(next[filter.field]??null,compiled.find(item=>item.output.id===filter.field)!.column.type,filter)))result.push(next)
 }
 const sortColumn=compiled.find(item=>item.output.id===spec.sortBy)!.column
 result.sort((a,b)=>{check();const left=a[spec.sortBy]??null,right=b[spec.sortBy]??null;if(left===null)return right===null?0:1;if(right===null)return -1;const compare=sortColumn.type==='number'?biCompare(left,right):left.localeCompare(right);return (spec.descending?-1:1)*compare})
 return {visualization:spec.visualization,columns:compiled.map(item=>item.column),rows:result.slice(0,spec.limit),truncated:incomplete||result.length>spec.limit,generatedAt:new Date().toISOString(),lineage:spec.inputs.map(input=>input.kind==='query'?input.query!.dataset:input.kind==='source'?'source:'+input.sourceId:'sql:'+input.queryId)}
}
