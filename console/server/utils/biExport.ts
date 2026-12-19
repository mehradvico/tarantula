import {randomBytes} from 'node:crypto'
import type {BiColumn,BiTable} from '../../shared/bi/types.ts'
import type {BiRunResult} from './biExecution.ts'
const limit=4*1024*1024,ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rels='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
export const escapeBiHtml=(text:unknown)=>String(text??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]!))
function bounded(text:string){if(Buffer.byteLength(text,'utf8')>limit)throw createError({statusCode:413,statusMessage:'bi_export_limit'});return text}
function numericText(value:string){return value.replace(/^[+-]/,'').replace(/[.eE+-]/g,'').replace(/^0+/,'').length<=15&&!/[eE]/.test(value)}
export function csvBiTable(table:BiTable,translate=(text:string)=>text){
 const quote=(value:string|null,column?:BiColumn)=>{
  let text=value??'';if(/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))throw createError({statusCode:422,statusMessage:'bi_export_invalid_text'})
  const lead=text.replace(/^[\s\uFEFF\u200B-\u200F\u202A-\u202E]*/,'')
  if(column?.type==='number'&&!numericText(text)||column?.type!=='number'&&(/^[=+@-]/.test(lead)||/^0\d/.test(lead)))text="'"+text
  return '"'+text.replaceAll('"','""')+'"'
 }
 const rows=['\ufeff'+table.columns.map(column=>quote(translate(column.label))).join(',')];let bytes=Buffer.byteLength(rows[0]!,'utf8')
 for(const row of table.rows){const line=table.columns.map(column=>quote(row[column.id]??null,column)).join(',');bytes+=Buffer.byteLength(line,'utf8')+2;if(bytes>limit)throw createError({statusCode:413,statusMessage:'bi_export_limit'});rows.push(line)}
 return rows.join('\r\n')+'\r\n'
}
const crcTable=Uint32Array.from({length:256},(_,index)=>{let value=index;for(let bit=0;bit<8;bit++)value=value&1?0xedb88320^(value>>>1):value>>>1;return value>>>0})
function crc(bytes:Buffer){let value=0xffffffff;for(const byte of bytes)value=crcTable[(value^byte)&255]!^(value>>>8);return (value^0xffffffff)>>>0}
/** Bounded ZIP STORE container: no compression worker, ZIP64, executable entry or external relationship. */
function zip(entries:{name:string;bytes:Buffer}[]):Buffer{
 const local:Buffer[]=[],central:Buffer[]=[];let offset=0,size=0
 for(const entry of entries){const name=Buffer.from(entry.name,'utf8'),checksum=crc(entry.bytes),header=Buffer.alloc(30);header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);header.writeUInt16LE(0x800,6);header.writeUInt16LE(33,12);header.writeUInt32LE(checksum,14);header.writeUInt32LE(entry.bytes.length,18);header.writeUInt32LE(entry.bytes.length,22);header.writeUInt16LE(name.length,26)
  const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(0x800,8);directory.writeUInt16LE(33,14);directory.writeUInt32LE(checksum,16);directory.writeUInt32LE(entry.bytes.length,20);directory.writeUInt32LE(entry.bytes.length,24);directory.writeUInt16LE(name.length,28);directory.writeUInt32LE(offset,42)
  local.push(header,name,entry.bytes);central.push(directory,name);offset+=header.length+name.length+entry.bytes.length;size+=directory.length+name.length
 }
 if(offset+size+22>limit)throw createError({statusCode:413,statusMessage:'bi_export_limit'})
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,...central,end],offset+size+end.length)
}
function xstring(value:string){
 return escapeBiHtml(value.replace(/_x[0-9a-f]{4}_/gi,match=>'_x005F_'+match.slice(1)).replace(/[\x00-\x08\x0b-\x1f\ufffe\uffff]/g,character=>'_x'+character.charCodeAt(0).toString(16).padStart(4,'0').toUpperCase()+'_'))
}
function columnName(index:number){let name='';do{name=String.fromCharCode(65+index%26)+name;index=Math.floor(index/26)-1}while(index>=0);return name}
export function xlsxBiResult(result:BiRunResult,language:'fa'|'en'):Buffer{
 const entries:{name:string;bytes:Buffer}[]=[],add=(name:string,text:string)=>{const bytes=Buffer.from(text,'utf8');total+=bytes.length;if(total>limit)throw createError({statusCode:413,statusMessage:'bi_export_limit'});entries.push({name,bytes})};let total=0
 const metadata:BiTable={columns:[{id:'key',label:language==='fa'?'ویژگی':'Property',type:'text'},{id:'value',label:language==='fa'?'مقدار':'Value',type:'text'}],rows:[{key:language==='fa'?'زمان دریافت؛ UTC':'Generated at; UTC',value:result.generatedAt},{key:language==='fa'?'نتیجه محدود شده':'Truncated',value:result.tables.some(item=>item.table.truncated)?(language==='fa'?'بله':'Yes'):(language==='fa'?'خیر':'No')},{key:language==='fa'?'شمارش یکتا':'Distinct counts',value:language==='fa'?'شمارهای یکتای گروه‌ها را جمع نکنید.':'Do not sum distinct counts across groups.'}],truncated:false,generatedAt:result.generatedAt}
 const tables=[...result.tables,{id:'details',title:language==='fa'?'اطلاعات خروجی':'Details',table:metadata}]
 if(tables.length>13)throw createError({statusCode:413,statusMessage:'bi_export_limit'})
 for(let index=0;index<tables.length;index++){
  const table=tables[index]!.table,range='A1:'+columnName(table.columns.length-1)+(table.rows.length+1),chunks:string[]=[];let bytes=0
  const push=(text:string)=>{bytes+=Buffer.byteLength(text,'utf8');if(total+bytes>limit)throw createError({statusCode:413,statusMessage:'bi_export_limit'});chunks.push(text)}
  push(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${ns}"><dimension ref="${range}"/><sheetViews><sheetView workbookViewId="0" rightToLeft="${language==='fa'?1:0}"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>`)
  table.columns.forEach((_,i)=>push(`<col min="${i+1}" max="${i+1}" width="26" customWidth="1"/>`));push('</cols><sheetData>')
  const rows=[Object.fromEntries(table.columns.map(column=>[column.id,column.label])),...table.rows]
  rows.forEach((row,r)=>{push(`<row r="${r+1}">`);table.columns.forEach((column,c)=>{const value=row[column.id]??'',reference=columnName(c)+(r+1);if(r>0&&value!==''&&column.type==='number'&&numericText(value))push(`<c r="${reference}" t="n"><v>${escapeBiHtml(value)}</v></c>`);else push(`<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${xstring(value)}</t></is></c>`)});push('</row>')})
  push(`</sheetData><autoFilter ref="${range}"/></worksheet>`);add('xl/worksheets/sheet'+(index+1)+'.xml',chunks.join(''))
 }
 add('[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${tables.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`)
 add('_rels/.rels',`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rels}/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
 add('xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${ns}" xmlns:r="${rels}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${tables.map((item,i)=>`<sheet name="${xstring((i+1)+' '+item.title.replace(/[:*?/\\[\]]/g,'_').slice(0,25))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`)
 add('xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${tables.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${rels}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}</Relationships>`)
 return zip(entries)
}
export function printBiResult(result:BiRunResult,language:'fa'|'en',autoPrint=false){
 const nonce=randomBytes(18).toString('base64'),fa=language==='fa',html=bounded(`<!doctype html><html lang="${language}" dir="${fa?'rtl':'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeBiHtml(result.title)}</title><link rel="stylesheet" href="/fonts/yekan-bakh.css"><style nonce="${nonce}">*{box-sizing:border-box}body{font:13px/1.8 YekanBakh,Arial,sans-serif;margin:24px;color:#202020;background:white}h1{font-size:20px;font-weight:500}h2{font-size:16px;font-weight:500;margin-top:28px}table{border-collapse:collapse;width:100%;font-size:11px;table-layout:auto}th,td{border:1px solid #ddd;padding:7px;text-align:start;overflow-wrap:anywhere}thead{display:table-header-group}tr{break-inside:avoid}p{font-size:12px;color:#555}button{padding:10px 18px;min-height:44px;border:1px solid #bbb;border-radius:8px;background:white;font:inherit}.tools{display:flex;gap:12px;align-items:center}.warning{color:#844600}@page{size:A4 landscape;margin:12mm}@media print{body{margin:0}.tools{display:none}h2{break-after:avoid}}</style></head><body><div class="tools"><button id="print" type="button">${fa?'چاپ / ذخیره PDF':'Print / Save PDF'}</button></div><h1>${escapeBiHtml(result.title)}</h1><p>${fa?'زمان دریافت؛ UTC':'Generated at; UTC'}: ${escapeBiHtml(result.generatedAt)}</p>${result.tables.map(item=>`<section><h2>${escapeBiHtml(item.title)}</h2>${item.table.truncated?`<p class="warning">${fa?'این نتیجه به حد ردیف محدود شده است.':'This result reached its row limit.'}</p>`:''}<table><thead><tr>${item.table.columns.map(column=>`<th scope="col">${escapeBiHtml(column.label)}</th>`).join('')}</tr></thead><tbody>${item.table.rows.map(row=>`<tr>${item.table.columns.map(column=>`<td dir="auto">${escapeBiHtml(row[column.id]??'—')}</td>`).join('')}</tr>`).join('')}</tbody></table>${!item.table.rows.length?`<p>${fa?'داده‌ای برای این پرسش ثبت نشده است.':'No rows for this query.'}</p>`:''}</section>`).join('')}<script nonce="${nonce}">document.getElementById('print').addEventListener('click',()=>window.print());${autoPrint?"window.addEventListener('load',()=>{const ready=document.fonts?document.fonts.ready:Promise.resolve();ready.then(()=>window.print())},{once:true});":''}</script></body></html>`)
 return {html,nonce}
}

export function csvBiResult(result:BiRunResult){
 if(result.tables.length===1)return {bytes:Buffer.from(csvBiTable(result.tables[0]!.table),'utf8'),type:'text/csv; charset=utf-8',name:'tarantula-report.csv'}
 const entries=result.tables.map((item,index)=>({name:'report-'+(index+1)+'.csv',bytes:Buffer.from(csvBiTable(item.table),'utf8')}))
 return {bytes:zip(entries),type:'application/zip',name:'tarantula-dashboard-csv.zip'}
}
