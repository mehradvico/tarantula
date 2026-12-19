import type {MarketingReport,MarketingSummary} from '../../shared/marketing/contracts.ts'
import type {BiRunResult} from './biExecution.ts'
import type {BiTable} from '../../shared/bi/types.ts'
import {buildMarketingPivot,tehranDay} from '../../shared/marketing/analytics.ts'
export const marketingBoards=['overview','campaigns','funnel','economics','retention-quality'] as const
export type MarketingBoard=typeof marketingBoards[number]
const labels:Record<keyof MarketingSummary,string>={sessions:'نشست',purchases:'خرید قطعی',bookings:'رزرو پرداخت‌شده',conversions:'تبدیل قطعی',newCustomers:'مشتری جدید',spend:'هزینه تبلیغات؛ تومان',impressions:'نمایش',clicks:'کلیک',netRevenue:'درآمد خالص؛ تومان',contribution:'حاشیه مشارکت؛ تومان',refunds:'بازپرداخت؛ تومان',cac:'CAC؛ تومان',roas:'ROAS',aov:'AOV؛ تومان',purchaseConversionRate:'نرخ تبدیل خرید',bookingConversionRate:'نرخ تبدیل رزرو',ctr:'CTR',cpc:'CPC؛ تومان'}
export interface MarketingPivotSpec {rowDimensions:string[];columnDimensions:string[];measures:string[]}
export function parseMarketingPivotSpec(input:unknown):MarketingPivotSpec|undefined{
 if(input===undefined)return undefined
 if(!input||typeof input!=='object'||Array.isArray(input))throw createError({statusCode:400,statusMessage:'marketing_invalid_pivot'})
 const raw=input as Record<string,unknown>,dimensions=['month','source','campaign','vendorKind','vendorId','city','serviceId','productId']
 const valid=(value:unknown,allowed:string[],max:number):value is string[]=>Array.isArray(value)&&value.length>0&&value.length<=max&&new Set(value).size===value.length&&value.every(item=>typeof item==='string'&&allowed.includes(item))
 if(Object.keys(raw).some(key=>!['rowDimensions','columnDimensions','measures'].includes(key))||!valid(raw.rowDimensions,dimensions,4)||!valid(raw.columnDimensions,dimensions,3)||!valid(raw.measures,['netRevenue','refund','contribution','gross','discount'],3))throw createError({statusCode:400,statusMessage:'marketing_invalid_pivot'})
 const columns=raw.columnDimensions
 if(raw.rowDimensions.some(value=>columns.includes(value)))throw createError({statusCode:400,statusMessage:'marketing_invalid_pivot'})
 return {rowDimensions:[...raw.rowDimensions],columnDimensions:[...raw.columnDimensions],measures:[...raw.measures]}
}
export function marketingExportResult(report:MarketingReport,board:MarketingBoard,version:number,generatedAt:string,pivotSpec?:MarketingPivotSpec):BiRunResult{
 const tables:BiRunResult['tables']=[]
 const commerceAvailable=report.quality.sources.some(source=>['commerce','conversions'].includes(source.id)&&source.available),sessionsAvailable=report.quality.sources.some(source=>source.id==='sessions'&&source.available)&&!report.filters.city
 const eventsAvailable=report.quality.sources.some(source=>source.id==='events'&&source.available)
 const unsupportedFunnel=board==='funnel'&&!!(report.filters.vendorId||report.filters.vendorKind||report.filters.city)
 const visible=(key:string,value:unknown)=>(unsupportedFunnel&&['count','rate','dropOff','failureCount','coverageRate','pageViews','sessions','itemViews','cartAdds','checkouts','bookingStarts','bookingPayments','failures','coveredSessions'].includes(key)||!commerceAvailable&&['purchases','bookings','conversions','paidConversions','sales'].includes(key)||(!commerceAvailable||!sessionsAvailable||!eventsAvailable)&&key==='count'||!sessionsAvailable&&key==='sessions')?null:value
 const previousVisible=(key:string,value:unknown)=>{
  const prior=report.comparison
  if(!prior)return null
  if(['purchases','bookings','conversions'].includes(key)&&(prior.truncated||!prior.sources.some(source=>['commerce','conversions'].includes(source.id)&&source.available)))return null
  if(key==='sessions'&&(prior.truncated||!prior.sources.some(source=>source.id==='sessions'&&source.available)))return null
  return value
 }
 function add(id:string,title:string,rows:Record<string,unknown>[],columns:[string,string,'text'|'number'|'date'][]){const table:BiTable={generatedAt,truncated:report.quality.warnings.some(warning=>warning.startsWith('Facts are truncated;')),columns:columns.map(([id,label,type])=>({id,label,type})),rows:rows.map(row=>Object.fromEntries(columns.map(([key])=>{const value=visible(key,row[key]);return [key,value===null||value===undefined?null:String(value)]})))};tables.push({id,title,table})}
 const keys=Object.keys(labels) as (keyof MarketingSummary)[]
 if(board==='overview'){
  add('summary','مدیریت کلان',keys.map(key=>({metric:labels[key],value:visible(key,report.overview[key]),previous:previousVisible(key,report.comparison?.summary[key]??null),absolute:report.comparison?.changes[key]?.absolute??null,percent:report.comparison?.changes[key]?.percent??null})),[['metric','شاخص','text'],['value','مقدار','number'],['previous','دوره مقایسه','number'],['absolute','اختلاف عددی','number'],['percent','اختلاف نسبی','number']])
  add('trend','روند',report.trend.map(row=>({...row})),[['label','دوره','text'],...keys.map(key=>[key,labels[key],'number'] as [string,string,'number'])])
  add('budgets','بودجه ماهانه',report.budgets.map(row=>({...row})),[['month','ماه','text'],['source','منبع','text'],['campaign','کمپین','text'],['budget','بودجه؛ تومان','number'],['actualSpend','هزینه؛ تومان','number'],['sales','تعداد خرید','number'],['salesTarget','هدف خرید','number'],['salesRate','تحقق خرید','number'],['bookings','تعداد رزرو','number'],['bookingTarget','هدف رزرو','number'],['bookingRate','تحقق رزرو','number'],['spendRate','مصرف بودجه','number'],['expectedSpendRate','آهنگ تقویمی','number'],['overPace','جلوتر از آهنگ','text']])
  add('annotations','رویدادهای کسب‌وکار',report.annotations.map(row=>({...row})),[['at','تاریخ','date'],['kind','نوع','text'],['title','عنوان','text']])
 }else if(board==='campaigns'||board==='economics')add('groups',board==='campaigns'?'کانال و کمپین':'اقتصاد محصول و نمایندگی',(board==='campaigns'?report.campaigns:report.economics).map(row=>({...row})),[['label','گروه','text'],...keys.map(key=>[key,labels[key],'number'] as [string,string,'number'])])
 else if(board==='funnel'){
  for(const type of ['purchase','booking'] as const)add(type,type==='purchase'?'قیف خرید':'قیف رزرو',report.funnels[type].map(row=>({...row})),[['name','مرحله','text'],['count','تعداد','number'],['failureCount','رویداد ناموفق ثبت‌شده','number'],['rate','نرخ عبور','number'],['dropOff','ریزش','number']])
  add('tracking','پوشش ردیابی صفحه و دستگاه',(report.quality.trackingCoverage??[]).map(row=>({...row})),[['page','صفحه','text'],['device','دستگاه','text'],['sessions','نشست مشاهده‌شده','number'],['pageViews','بازدید','number'],['itemViews','مشاهده محصول','number'],['cartAdds','افزودن به سبد','number'],['checkouts','شروع پرداخت','number'],['bookingStarts','شروع رزرو','number'],['bookingPayments','شروع پرداخت رزرو','number'],['failures','رویداد ناموفق','number'],['coveredSessions','نشست ردیابی‌شده','number'],['coverageRate','پوشش ردیابی','number']])
 }else{
  add('cohorts','بازگشت و ارزش مشتری',report.cohorts.map(row=>({...row})),[['basis','مبنای اولین پرداخت','text'],['month','گروه ماه','text'],['horizon','افق روز','number'],['customers','مشتری','number'],['eligibleCustomers','گروه کامل‌شده','number'],['repeatCustomers','خرید مجدد','number'],['repeatRate','نرخ خرید مجدد','number'],['netLtv','LTV خالص؛ تومان','number'],['contributionLtv','LTV حاشیه مشارکت؛ تومان','number']])
  add('sources','سلامت داده',report.quality.sources.map(row=>({...row})),[['id','منبع','text'],['available','در دسترس','text'],['lastUpdatedAt','آخرین داده معتبر','text'],['error','خطا','text']])
  add('issues','بررسی اختلاف‌ها',report.quality.issues.map(row=>({...row})),[['reason','اختلاف','text'],['status','وضعیت','text'],['note','یادداشت','text'],['updatedAt','به‌روزرسانی','text']])
  if(report.experiments){add('experiments','پیامد مالی نسخه‌های آزمایش؛ توصیفی',report.experiments.rows.map(row=>({...row})),[['name','آزمایش','text'],['revision','نسخه تعریف','number'],['variant','نسخه نمایشی','text'],['paidConversions','پرداخت قطعی','number'],['purchases','خرید','number'],['bookings','رزرو','number'],['netRevenue','درآمد خالص؛ تومان','number'],['refunds','بازپرداخت؛ تومان','number']]);add('experiment-coverage','پوشش تطبیق آزمایش',[...Object.entries(report.experiments.coverage).map(([key,value])=>({key,value})),...report.experiments.warnings.map(value=>({key:'warning',value}))],[['key','ویژگی','text'],['value','مقدار','text']])}
 }
 if(board==='campaigns'&&pivotSpec){
  if(report.quality.warnings.some(warning=>warning.startsWith('Facts are truncated;')))throw createError({statusCode:503,statusMessage:'marketing_pivot_incomplete'})
  const data=report.details.conversions.map(row=>({...row,month:tehranDay(row.paidAt).slice(0,7)})),pivot=buildMarketingPivot(data,pivotSpec.rowDimensions,pivotSpec.columnDimensions,pivotSpec.measures)
  if(1+pivot.columns.length*pivotSpec.measures.length+pivotSpec.measures.length>24)throw createError({statusCode:413,statusMessage:'marketing_pivot_column_limit'})
  const columns:[string,string,'text'|'number'|'date'][]=[['label','گروه','text']]
  pivot.columns.forEach((column,index)=>pivotSpec.measures.forEach((measure,metric)=>columns.push([`c${index}_${metric}`,column.values.join(' / ')+' · '+(labels[measure as keyof MarketingSummary]??measure),'number'])))
  pivotSpec.measures.forEach((measure,index)=>columns.push(['total_'+index,'جمع '+measure,'number']))
  const rows=pivot.rows.map(row=>({label:row.values.join(' / ')+(row.subtotal?' · جمع گروه':''),...Object.fromEntries(pivot.columns.flatMap((column,index)=>pivotSpec.measures.map((measure,metric)=>[`c${index}_${metric}`,row.cells[column.key]?.[measure]??null]))),...Object.fromEntries(pivotSpec.measures.map((measure,index)=>['total_'+index,row.totals[measure]??null]))}))
  rows.push({label:'جمع کل',...Object.fromEntries(pivot.columns.flatMap((column,index)=>pivotSpec.measures.map((measure,metric)=>[`c${index}_${metric}`,null]))),...Object.fromEntries(pivotSpec.measures.map((measure,index)=>['total_'+index,pivot.totals[measure]??null]))})
  add('pivot','جدول محوری مبالغ؛ تومان',rows,columns)
 }
 if(board==='economics')add('payments','ردیف‌های مجاز پرداخت',report.details.conversions.map(row=>({...row})),[['id','شناسه تبدیل','text'],['paymentId','شناسه پرداخت','text'],['orderId','شناسه سفارش','text'],['bookingId','شناسه رزرو','text'],['sessionId','نشست مستعار','text'],['source','منبع','text'],['campaign','کمپین','text'],['unattributedReason','دلیل بدون انتساب','text'],['campaignMappingReason','وضعیت کمپین','text'],['type','نوع','text'],['paidAt','پرداخت؛ UTC','text'],['vendorKind','نوع Vendor','text'],['vendorId','Vendor','text'],['serviceId','خدمت','text'],['status','وضعیت','text'],['netRevenue','درآمد خالص؛ تومان','number'],['refund','بازپرداخت؛ تومان','number'],['contribution','حاشیه مشارکت؛ تومان','number']])
 add('context','محدوده گزارش',[...Object.entries(report.filters).map(([key,value])=>({key,value})),{key:'currency',value:'IRT / تومان'},{key:'timeZone',value:'Asia/Tehran'},{key:'comparison_from',value:report.comparison?.from??''},{key:'comparison_to',value:report.comparison?.to??''},...report.quality.warnings.map((value,index)=>({key:'warning_'+(index+1),value}))],[['key','ویژگی','text'],['value','مقدار','text']])
 return {kind:'dashboard',id:'marketing-'+board,title:'تحلیل و رشد مارکتینگ — '+board,version,tables,generatedAt}
}
