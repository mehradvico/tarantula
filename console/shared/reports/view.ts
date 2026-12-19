export interface ReportColumn { id: string; label: string; type: 'text' | 'number' | 'date' | 'path' }
export interface ReportDataset { id: string; label: string; description: string; columns: ReportColumn[]; sourceLimited: boolean }
const col=(id: string,label: string,type: ReportColumn['type']='number'): ReportColumn=>({id,label,type})
export const REPORT_DATASETS: ReportDataset[] = [
 {id:'daily',label:'روند روزانه',description:'آمار هر روز در بازهٔ انتخابی؛ بازدیدکننده و نشستِ روزها را با هم جمع نکنید.',sourceLimited:false,columns:[col('day','تاریخ','date'),col('users','بازدیدکننده'),col('sessions','نشست'),col('pageViews','بازدید صفحه'),col('events','رویداد')]},
 {id:'event_types',label:'رویدادهای پرتکرار',description:'۲۰ نوع رویداد پرتکرار گزارش پایه؛ این منبع فهرست همهٔ رویدادها نیست.',sourceLimited:true,columns:[col('name','نام رویداد','text'),col('count','تعداد وقوع')]},
 {id:'pages',label:'صفحه‌های پربازدید',description:'۳۰ صفحهٔ پربازدید گزارش پایه؛ شمار یکتای صفحه‌ها قابل جمع‌زدن نیست.',sourceLimited:true,columns:[col('path','صفحه','path'),col('pageViews','بازدید صفحه'),col('users','بازدیدکننده')]},
 {id:'products',label:'تعامل و خرید محصولات',description:'کالاهای دارای فعالیت یا خرید؛ فقط نمایندگی‌های فعال و تأییدشده. تعداد خریدِ ردیف‌ها، تعداد سفارش یکتای کل نیست.',sourceLimited:false,columns:[col('productId','شناسهٔ کالا','text'),col('name','نام کالا','text'),col('views','بازدید جزئیات'),col('cartAdds','افزودن به سبد'),col('cartUnits','واحد افزوده‌شده'),col('confirmedOrders','خرید قطعی'),col('confirmedUnits','واحد کالای خریداری‌شده')]},
 {id:'services',label:'رزرو خدمات',description:'رزروهای پرداخت‌شده و لغونشدهٔ نمایندگی‌های فعال و تأییدشده؛ یک رزرو چندخدمتی ممکن است در چند ردیف باشد.',sourceLimited:false,columns:[col('vendorId','شناسهٔ نمایندگی','text'),col('vendorName','نمایندگی','text'),col('serviceId','شناسهٔ خدمت','text'),col('serviceName','خدمت','text'),col('packageName','بسته','text'),col('bookings','تعداد رزرو')]},
]
export const SERVICE_KINDS=['clinic','groomer','coach','school','pansion'] as const
export interface ReportSpec { dataset: string; days: 7 | 30; kind: string; columns: string[]; search: string; sortBy: string; descending: boolean; limit: number }
export type ReportRow=Record<string,string|number|null>
export interface ReportTable { spec: ReportSpec; columns: ReportColumn[]; rows: ReportRow[]; matchedRows: number; sourceRows: number; truncated: boolean; sourceLimited: boolean; generatedAt: string }
export function defaultReportSpec(dataset='daily'): ReportSpec {
 const source=REPORT_DATASETS.find(item=>item.id===dataset)??REPORT_DATASETS[0]!
 return {dataset:source.id,days:7,kind:'clinic',columns:source.columns.map(item=>item.id),search:'',sortBy:source.columns.find(item=>item.type==='number')?.id??source.columns[0]!.id,descending:true,limit:100}
}
export function parseReportSpec(raw: unknown): ReportSpec|null {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const b=raw as Record<string,unknown>,dataset=REPORT_DATASETS.find(item=>item.id===b.dataset)
 if(!dataset || (b.days!==7&&b.days!==30) || typeof b.kind!=='string' || !(SERVICE_KINDS as readonly string[]).includes(b.kind))return null
 if(!Array.isArray(b.columns)||!b.columns.length||b.columns.length>10||new Set(b.columns).size!==b.columns.length||b.columns.some(id=>typeof id!=='string'||!dataset.columns.some(item=>item.id===id)))return null
 if(typeof b.search!=='string'||b.search.length>200||typeof b.sortBy!=='string'||!dataset.columns.some(item=>item.id===b.sortBy)||typeof b.descending!=='boolean'||typeof b.limit!=='number'||!Number.isInteger(b.limit)||b.limit<1||b.limit>1000)return null
 return {dataset:dataset.id,days:b.days,kind:b.kind,columns:[...b.columns] as string[],search:b.search.trim(),sortBy:b.sortBy,descending:b.descending,limit:b.limit}
}
const normalize=(value: string)=>value.normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').toLocaleLowerCase().trim()
export function buildReportTable(spec: ReportSpec, input: Record<string,unknown>[]): ReportTable {
 const dataset=REPORT_DATASETS.find(item=>item.id===spec.dataset)
 if(!dataset||!parseReportSpec(spec)||input.length>20000)throw Error('invalid_report_data')
 const rows: ReportRow[]=input.map(raw=>Object.fromEntries(dataset.columns.map(column=>{
  const value=raw[column.id]
  if(column.type==='number'){
   if(value!==null&&(typeof value!=='number'||!Number.isSafeInteger(value)||value<0))throw Error('invalid_report_data')
   return [column.id,value]
  }
  if(typeof value==='number'&&Number.isSafeInteger(value))return [column.id,String(value)]
  if(typeof value!=='string'||value.length>4096)throw Error('invalid_report_data')
  return [column.id,value]
 })))
 const term=normalize(spec.search)
 const matched=term?rows.filter(row=>dataset.columns.some(column=>column.type!=='number'&&normalize(String(row[column.id]??'')).includes(term))):rows
 const sorted=[...matched].sort((a,b)=>{
  const left=a[spec.sortBy],right=b[spec.sortBy]
  if(left===null)return right===null?0:1
  if(right===null)return -1
  const compare=typeof left==='number'&&typeof right==='number'?left-right:String(left).localeCompare(String(right))
  return (spec.descending?-1:1)*compare
 })
 const columns=spec.columns.map(id=>dataset.columns.find(column=>column.id===id)!)
 return {spec,columns,rows:sorted.slice(0,spec.limit).map(row=>Object.fromEntries(columns.map(column=>[column.id,row[column.id]??null]))),matchedRows:matched.length,sourceRows:rows.length,truncated:matched.length>spec.limit,sourceLimited:dataset.sourceLimited,generatedAt:new Date().toISOString()}
}
function csvCell(value: unknown): string {
 let text=value===null||value===undefined?'':String(value)
 if(typeof value==='string'&&/^[=+\-@]/.test(text.trimStart()))text="'"+text
 return '"'+text.replaceAll('"','""')+'"'
}
export function reportCsv(table: Pick<ReportTable,'columns'|'rows'>,t: (label: string)=>string): string {
 return '\ufeff'+[table.columns.map(column=>csvCell(t(column.label))).join(','),...table.rows.map(row=>table.columns.map(column=>csvCell(row[column.id])).join(','))].join('\r\n')+'\r\n'
}
