import {reportDimensionName,reportFieldName} from '../../shared/presentation/values'
import type {BusinessNameReference} from '../../shared/business/names'
import {pageTitle} from '~/utils/pageTitle'
import type {ReportColumn,ReportRow} from '../../shared/reports/view'
import type {ExploreTable} from '../../shared/reports/exploration'

/** Business dimensions contain source names after a middle dot and identity keys before it. */
function businessDimension(id:string,value:string,row?:ReportRow):{reference:BusinessNameReference;sourceName:string}|null {
 if(id==='vendorId'&&/^\d+$/.test(value)&&['store','clinic','groomer','coach','pansion','school'].includes(String(row?.vendorKind)))return {reference:{type:'vendor',id:value,kind:String(row!.vendorKind) as BusinessNameReference['kind']},sourceName:''}
 const [identity,...parts]=value.split(' · '),segments=(identity??'').split(':'),sourceName=parts.join(' · ').trim()
 const kinds:Record<string,string>={'2':'clinic','3':'groomer','4':'coach','5':'pansion','6':'school'}
 if(id==='product'&&/^\d+$/.test(identity??''))return {reference:{type:'product',id:identity!},sourceName}
 if(id==='service'&&['خدمت کلینیک','خدمت آرایشگاه','خدمت مربی','دورهٔ مدرسه'].includes(sourceName))return /^\d+:\d+:\d+$/.test(identity??'')&&kinds[segments[0]??'']?{reference:{type:'service',id:segments[2]!,kind:kinds[segments[0]!] as BusinessNameReference['kind'],vendorId:segments[1]},sourceName:''}:null
 if(!['vendor','service','package'].includes(id)||!segments.every(part=>/^\d+$/.test(part)))return null
 const kind=kinds[segments[0]??'']
 if(!kind||segments.length!==({vendor:2,service:3,package:4} as Record<string,number>)[id])return null
 return {reference:{type:id as 'vendor'|'service'|'package',id:segments.at(-1)!,kind:kind as BusinessNameReference['kind'],...(id!=='vendor'?{vendorId:segments[1]}:{})},sourceName}
}
export function useReportDisplay(table?:()=>ExploreTable|null|undefined){
 const ui=useLocale(),{eventName}=useEventDisplay()
 const references=computed(()=>table?.()?.rows.flatMap(row=>(table?.()?.columns??[]).flatMap(column=>{const entry=businessDimension(column.id,String(row[column.id]??''),row);return entry&&!entry.sourceName?[entry.reference]:[]}))??[])
 const names=useBusinessNames(references)
 const fieldName=(id:string,label=id)=>reportFieldName(id,label,ui.language.value)
 function dimensionName(id:string,value:string,type?:ReportColumn['type'],row?:ReportRow){
  if(id==='event')return eventName(value)
  if(type==='path')return ui.t(pageTitle(value))
  const entry=businessDimension(id,value,row)
  if(entry)return entry.sourceName||names.name(entry.reference)
  return reportDimensionName(id,value,ui.language.value)||'—'
 }
 return {fieldName,dimensionName}
}
