import {biField,biName,biObject,type BiColumn,type BiTable,type Cell} from './types.ts'
import {biNumber} from './arithmetic.ts'
class ExactNumber{readonly value:string;constructor(value:string){biNumber(value);this.value=value}}
const maximum=256*1024
function parseJson(text:string):unknown{
 return JSON.parse(text,(_key:string,value:unknown,context?:{source?:string})=>{
  if(typeof value!=='number')return value
  if(context?.source)return new ExactNumber(context.source)
  throw Error('bi_exact_json_numbers_unavailable')
 })
}
function cell(value:unknown):Cell{
 if(value===null||value===undefined)return null
 const result=value instanceof ExactNumber?value.value:typeof value==='string'?value:typeof value==='boolean'?String(value):undefined
 if(result===undefined||result.length>4096)throw Error('bi_invalid_source_cell')
 for(let i=0;i<result.length;i++)if(result.charCodeAt(i)>=0xd800&&result.charCodeAt(i)<=0xdfff){if(result.charCodeAt(i)>0xdbff||i+1>=result.length||result.charCodeAt(i+1)<0xdc00||result.charCodeAt(i+1)>0xdfff)throw Error('bi_invalid_source_cell');i++}
 return result
}
function table(columns:BiColumn[],rows:unknown[][]):BiTable{
 if(!columns.length||columns.length>32||rows.length>1000||new Set(columns.map(column=>column.id)).size!==columns.length)throw Error('bi_source_limit')
 const result=rows.map(row=>{
  if(row.length!==columns.length)throw Error('bi_source_shape')
  return Object.fromEntries(columns.map((column,index)=>{
   const value=cell(row[index]);if(value!==null&&column.type==='number')biNumber(value)
   if(value!==null&&column.type==='date'&&!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value))throw Error('bi_source_date')
   if(value!==null&&column.type==='date'&&!Number.isFinite(Date.parse(value)))throw Error('bi_source_date')
   return [column.id,value]
  }))
 })
 const output:BiTable={columns,rows:result,truncated:false,generatedAt:new Date().toISOString()}
 if(new TextEncoder().encode(JSON.stringify(output)).length>512*1024)throw Error('bi_source_limit')
 return output
}
function makeColumns(labels:string[],rows:unknown[][]):BiColumn[]{
 const used=new Set<string>()
 return labels.map((label,index)=>{let id=biField(label)?label:'c'+(index+1);let suffix=1;while(used.has(id))id='c'+(index+1)+'_'+suffix++;used.add(id)
  const values=rows.map(row=>row[index]).filter(value=>value!==null&&value!==undefined),numeric=values.length>0&&values.every(value=>value instanceof ExactNumber)
  return {id,label:label.slice(0,80)||'Column '+(index+1),type:numeric?'number':'text',additive:false}
 })
}
export function importBiJson(text:string,byteLimit=maximum):BiTable{
 if(new TextEncoder().encode(text).length>byteLimit)throw Error('bi_source_limit')
 const raw=parseJson(text.replace(/^\ufeff/,''))
 if(Array.isArray(raw)){
  if(!raw.length||raw.length>1000||raw.some(row=>!biObject(row)||row instanceof ExactNumber))throw Error('bi_source_shape')
  const keys=[...new Set(raw.flatMap(row=>Object.keys(row as object)))];if(!keys.length||keys.length>32)throw Error('bi_source_limit')
  const rows=raw.map(row=>keys.map(key=>Object.hasOwn(row,key)?row[key]:null))
  return table(makeColumns(keys,rows),rows)
 }
 if(!biObject(raw)||!Array.isArray(raw.columns)||!Array.isArray(raw.rows)||!raw.columns.length||raw.columns.length>32||raw.rows.length>1000)throw Error('bi_source_shape')
 const columns:BiColumn[]=raw.columns.map(column=>{if(!biObject(column)||!biField(column.id)||!biName(column.label)||!['text','number','date','path'].includes(String(column.type)))throw Error('bi_source_shape');return {id:column.id,label:column.label,type:column.type as BiColumn['type'],additive:false}})
 const rows=raw.rows.map(row=>{if(Array.isArray(row))return row;if(!biObject(row)||row instanceof ExactNumber||Object.keys(row).some(key=>!columns.some(column=>column.id===key)))throw Error('bi_source_shape');return columns.map(column=>Object.hasOwn(row,column.id)?row[column.id]:null)})
 return table(columns,rows)
}
export function importBiCsv(text:string,delimiter=','):BiTable{
 if(new TextEncoder().encode(text).length>maximum||![',',';','\t'].includes(delimiter))throw Error('bi_source_limit')
 text=text.replace(/^\ufeff/,'');const records:string[][]=[];let row:string[]=[],value='',quoted=false,closed=false,dirty=false
 const field=()=>{row.push(value);value='';closed=false;if(row.length>32)throw Error('bi_source_limit')}
 const record=()=>{field();records.push(row);row=[];dirty=false;if(records.length>1001)throw Error('bi_source_limit')}
 for(let i=0;i<text.length;i++){
  const character=text[i]!
  if(quoted){if(character==='"'){if(text[i+1]==='"'){value+='"';i++}else{quoted=false;closed=true}}else value+=character}
  else if(character===delimiter){field();dirty=true}
  else if(character==='\r'||character==='\n'){if(character==='\r'&&text[i+1]==='\n')i++;record()}
  else if(character==='"'&&!value&&!closed){quoted=true;dirty=true}
  else{if(closed||character==='"')throw Error('bi_invalid_csv');value+=character;dirty=true}
  if(value.length>4096)throw Error('bi_source_limit')
 }
 if(quoted)throw Error('bi_invalid_csv');if(dirty||row.length||value||closed)record()
 const labels=records.shift();if(!labels?.length||labels.some(label=>!label.trim())||new Set(labels).size!==labels.length)throw Error('bi_source_shape')
 return table(makeColumns(labels,records),records)
}
export function validateBiTable(raw:unknown):raw is BiTable{
 if(!biObject(raw)||!Array.isArray(raw.columns)||!raw.columns.length||raw.columns.length>64||!Array.isArray(raw.rows)||raw.rows.length>1000||typeof raw.truncated!=='boolean'||typeof raw.generatedAt!=='string'||!Number.isFinite(Date.parse(raw.generatedAt)))return false
 const columns=raw.columns as BiColumn[]
 if(new Set(columns.map(column=>column?.id)).size!==columns.length||columns.some(column=>!column||!biField(column.id)||typeof column.label!=='string'||column.label.length>200||!['text','number','date','path'].includes(column.type)))return false
 try{for(const row of raw.rows){if(!biObject(row))return false;for(const column of columns){const value=row[column.id];if(value!==null&&typeof value!=='string')return false;cell(value);if(value!==null&&column.type==='number')biNumber(value as string)}}}catch{return false}
 return true
}
