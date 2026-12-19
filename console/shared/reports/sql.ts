export interface SqlParameter {name:string;type:'text'|'number'|'date'|'boolean';value:string|null}
export interface SqlRequest {connectionId:string;sql:string;parameters:SqlParameter[];limit:number}
export interface SqlConnectionInput {name:string;connectionString:string;schemas:string[]}
export interface SqlConnectionMeta {id:string;name:string;schemas:string[];version:number;hasCredential:boolean;builtin:boolean;createdAt:string;updatedAt:string}
export interface SqlPrivateSource {connectionString:string;schemas:string[]}
export interface SqlSchema {tables:{schema:string;name:string;columns:{name:string;type:string;nullable:boolean}[]}[];truncated:boolean}
export interface SqlReport {data:{columns:{name:string;type:'number'|'text'|'date'}[];rows:(string|null)[][];truncated:boolean;truncatedCells:boolean};generatedAt:string}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const control=(v:string)=>/[\x00-\x1f\x7f]/.test(v)
export const sqlIdentifier=(v:unknown):v is string=>typeof v==='string'&&!control(v)&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(v)
export const sqlConnectionId=(v:unknown):v is string=>v==='pastil'||typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)
export const sqlName=(v:unknown):v is string=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=60&&!control(v)&&!/[<>]/.test(v)
export function boundedSqlNumber(value:string):boolean{
 const match=/^[+-]?([0-9]+)(?:[.]([0-9]+))?(?:[eE]([+-]?[0-9]{1,2}))?$/.exec(value)
 if(!match)return false
 const fraction=match[2]??'',exponent=Number(match[3]??0),digits=(match[1]+fraction).replace(/^0+/,'').replace(/0+$/,'')
 if(digits.length>28||fraction.replace(/0+$/,'').length-exponent>28)return false
 const zero=BigInt(0),ten=BigInt(10),maximum=BigInt(1000000000000)
 let integer=BigInt(match[1]+fraction),scale=fraction.length-exponent
 // Long trailing zeroes are exact, but do not build enormous BigInt powers for user input.
 while(scale>0&&integer%ten===zero){integer/=ten;scale--;if(integer===zero){scale=0;break}}
 if(Math.abs(scale)>99)return false
 return scale>=0?integer<=maximum*ten**BigInt(scale):integer*ten**BigInt(-scale)<=maximum
}
function parameter(raw:unknown):SqlParameter|null{
 if(!object(raw)||!sqlIdentifier(raw.name)||raw.name.toLowerCase().startsWith('__tk_')||typeof raw.type!=='string'||!['text','number','date','boolean'].includes(raw.type)||(raw.value!==null&&(typeof raw.value!=='string'||raw.value.length>2000)))return null
 if(typeof raw.value==='string'){
  if(raw.type==='number'&&!boundedSqlNumber(raw.value))return null
  if(raw.type==='boolean'&&!['true','false'].includes(raw.value))return null
  if(raw.type==='date'&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[.]\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/.test(raw.value)||!Number.isFinite(Date.parse(raw.value))))return null
 }
 return {name:raw.name,type:raw.type as SqlParameter['type'],value:raw.value as string|null}
}
export function parseSqlRequest(raw:unknown):SqlRequest|null{
 if(!object(raw)||!sqlConnectionId(raw.connectionId)||typeof raw.sql!=='string'||!raw.sql.trim()||raw.sql.length>12000||raw.sql.includes('\0')||!Number.isSafeInteger(raw.limit)||Number(raw.limit)<1||Number(raw.limit)>1000||!Array.isArray(raw.parameters)||raw.parameters.length>20)return null
 const parameters=raw.parameters.map(parameter);if(parameters.some(value=>!value)||new Set(parameters.map(value=>value!.name.toLowerCase())).size!==parameters.length)return null
 return {connectionId:raw.connectionId,sql:raw.sql,parameters:parameters as SqlParameter[],limit:Number(raw.limit)}
}
export function parseSqlConnectionInput(raw:unknown):SqlConnectionInput|null{
 if(!object(raw)||!sqlName(raw.name)||typeof raw.connectionString!=='string'||raw.connectionString.length>4096||control(raw.connectionString)||!Array.isArray(raw.schemas)||raw.schemas.length<1||raw.schemas.length>10||raw.schemas.some(schema=>!sqlIdentifier(schema))||new Set(raw.schemas.map(schema=>String(schema).toLowerCase())).size!==raw.schemas.length)return null
 return {name:raw.name,connectionString:raw.connectionString,schemas:[...raw.schemas] as string[]}
}
const label=(value:unknown,empty=false):value is string=>typeof value==='string'&&value.length<=128&&(empty||value.length>0)&&!control(value)
export function parseSqlSchema(raw:unknown):SqlSchema|null{
 if(!object(raw)||!Array.isArray(raw.tables)||raw.tables.length>100||typeof raw.truncated!=='boolean')return null
 const tables:SqlSchema['tables']=[]
 for(const table of raw.tables){
  if(!object(table)||!sqlIdentifier(table.schema)||!label(table.name)||!Array.isArray(table.columns)||table.columns.length<1||table.columns.length>64)return null
  const columns:SqlSchema['tables'][number]['columns']=[]
  for(const column of table.columns){if(!object(column)||!label(column.name)||!label(column.type)||typeof column.nullable!=='boolean')return null;columns.push({name:column.name,type:column.type,nullable:column.nullable})}
  tables.push({schema:table.schema,name:table.name,columns})
 }
 if(new Set(tables.map(table=>JSON.stringify([table.schema,table.name]))).size!==tables.length)return null
 return {tables,truncated:raw.truncated}
}
export function parseSqlReport(request:SqlRequest,raw:unknown):SqlReport|null{
 if(!object(raw)||!object(raw.data)||typeof raw.generatedAt!=='string'||!Number.isFinite(Date.parse(raw.generatedAt)))return null
 const data=raw.data
 if(!Array.isArray(data.columns)||data.columns.length<1||data.columns.length>64||!Array.isArray(data.rows)||data.rows.length>request.limit||typeof data.truncated!=='boolean'||typeof data.truncatedCells!=='boolean')return null
 const columns:SqlReport['data']['columns']=[]
 for(const column of data.columns){if(!object(column)||!label(column.name,true)||typeof column.type!=='string'||!['number','text','date'].includes(column.type))return null;columns.push({name:column.name,type:column.type as 'number'|'text'|'date'})}
 const rows:SqlReport['data']['rows']=[]
 for(const row of data.rows){if(!Array.isArray(row)||row.length!==columns.length||row.some(cell=>cell!==null&&(typeof cell!=='string'||cell.length>4000)))return null;rows.push([...row] as (string|null)[])}
 return {data:{columns,rows,truncated:data.truncated,truncatedCells:data.truncatedCells},generatedAt:raw.generatedAt}
}

export interface SqlQueryRevision {version:number;name:string;spec:SqlRequest;updatedAt:string}
export interface SavedSqlQuery extends SqlQueryRevision {id:string;createdAt:string;history:SqlQueryRevision[]}
