import {BI_COPY,type BiCopyKey} from '../../shared/bi/copy.ts'
import type {BiColumn} from '../../shared/bi/types.ts'
import {pageTitle} from '../utils/pageTitle'
export function useBiCopy(){
 const ui=useLocale(),nf=ui.numberFormatter()
 const c=(key:BiCopyKey)=>BI_COPY[key][ui.language.value==='fa'?0:1]
 function error(reason:unknown){const code=String((reason as {data?:{statusMessage?:string};statusMessage?:string}).data?.statusMessage??(reason as {statusMessage?:string}).statusMessage??'')
  if(code==='bi_pdf_not_configured'||code==='bi_pdf_unavailable')return ui.language.value==='fa'?'سرویس PDF سمت سرور پیکربندی نشده یا در دسترس نیست؛ چاپ مرورگر همچنان موجود است.':'Server PDF is not configured or unavailable. Browser print remains available.'
  if(code==='bi_pdf_font_missing')return ui.language.value==='fa'?'فونت فارسیِ PDF روی سرور تنظیم نشده است.':'A Persian PDF font is not configured on the server.'
  if(code.startsWith('bi_llm_'))return ui.language.value==='fa'?'سرویس مدل زبانی آماده نیست یا اجازهٔ ارسال پرسش داده نشده است؛ روش محلی را انتخاب کنید.':'The language model is unavailable or question-sharing consent is missing. Use local patterns.'
  if(code.startsWith('bi_mail_'))return ui.language.value==='fa'?'ارسال ایمیل یا گیرنده مجاز نیست؛ تنظیم سرویس و فهرست گیرندگان را بررسی کنید.':'Email sending or the recipient is unavailable. Check provider settings and the recipient allowlist.'
  if(code==='bi_external_embed_disabled'||code==='bi_embed_origin_denied')return ui.language.value==='fa'?'جاسازی خارجی یا این مبدأ در تنظیمات سرور مجاز نشده است.':'External embedding or this origin is not approved in server configuration.'
  if(code.includes('conflict'))return c('conflict');if(code==='bi_queries_busy')return c('busy');if(code.includes('denied')||code==='bi_saved_reports_only')return c('denied');if(code==='bi_folder_not_empty')return c('folderNotEmpty');if(code==='bi_source_in_use')return c('sourceInUse');if(code==='bi_api_endpoint_not_approved')return c('sourceNotApproved');if(code==='bi_join_not_unique')return c('joinDuplicate');if(code==='bi_model_incomplete_source')return c('incomplete');if(code.includes('limit')||code==='definition_quota_exceeded')return c('limit');if(code.includes('key')||code==='bi_audit_integrity'||code.includes('credentials'))return c('keyUnavailable');if(code==='bi_share_content_changed')return c('shareChanged');if(code.includes('source_shape')||code==='bi_invalid_csv'||code.includes('source_cell'))return c('invalidFile');if(code==='bi_question_unsupported')return c('questionUnsupported');if(code==='dashboard_parameter_invalid')return c('parameterInvalid');if(code.includes('unavailable'))return c('sourceUnavailable');return c('failed')
 }
 function cell(value:string|null|undefined,column:BiColumn){if(value===null||value===undefined)return '—';if(column.type==='path')return ui.t(pageTitle(value));if(column.type==='date'){const at=new Date(/^\d{4}-\d{2}-\d{2}$/.test(value)?value+'T12:00:00+03:30':value);return Number.isFinite(at.getTime())?ui.formatDate(at,{year:'numeric',month:'short',day:'numeric'}):value}
  if(column.type==='number'){
   if(/^[+-]?\d+$/.test(value)){try{return nf.format(BigInt(value))}catch{return value}}
   if(/^[+-]?\d+[.]\d+$/.test(value)){const [integer,fraction]=value.split('.');try{return (integer==='-0'?(ui.language.value==='fa'?'−۰':'-0'):nf.format(BigInt(integer!)))+(ui.language.value==='fa'?'٫':'.')+(ui.language.value==='fa'?fraction!.replace(/\d/g,digit=>'۰۱۲۳۴۵۶۷۸۹'[Number(digit)]!):fraction)}catch{return value}}
  }return value
 }
 return {...ui,c,error,cell,nf}
}
