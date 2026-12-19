import {biProviderHttp} from './biProviderHttp.ts'
export const biEmailAddress=(value:unknown):value is string=>typeof value==='string'&&value.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?[.][A-Za-z]{2,63}$/.test(value)
export function biMailTargets(raw:unknown):string[]{
 if(!Array.isArray(raw)||!raw.length||raw.length>5||raw.some(value=>!biEmailAddress(value)))throw createError({statusCode:400,statusMessage:'bi_mail_recipient_invalid'})
 const allowed=(process.env.NUXT_BI_MAIL_ALLOWED_RECIPIENTS??'').split(',').map(value=>value.trim().toLowerCase()).filter(Boolean),to=[...new Set((raw as string[]).map(value=>value.toLowerCase()))]
 if(allowed.length>100||!to.every(value=>allowed.includes(value)))throw createError({statusCode:403,statusMessage:'bi_mail_recipient_denied'})
 return to
}
export const biMailReady=()=>process.env.NUXT_BI_MAIL_ENABLED==='true'&&!!process.env.NUXT_BI_MAIL_KEY&&biEmailAddress(process.env.NUXT_BI_MAIL_SENDER)
/** Returns provider acceptance, not delivery to a human. Never retry an ambiguous network failure. */
export async function sendBiMail(to:string[],title:string,bytes:Buffer,signal?:AbortSignal){
 if(!biMailReady())throw Error('bi_mail_not_configured');to=biMailTargets(to)
 if(bytes.length>512*1024)throw Error('bi_mail_attachment_limit')
 const reply=await biProviderHttp('https://api.smtp2go.com/v3/email/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({api_key:process.env.NUXT_BI_MAIL_KEY,sender:process.env.NUXT_BI_MAIL_SENDER,to,subject:'Tarantula — '+title.replace(/[\r\n]/g,' ').slice(0,160),text_body:'Scheduled report snapshot. The attached XLSX includes the generated time and any truncation warning. Provider acceptance does not prove recipient delivery.',attachments:[{filename:'tarantula-report.xlsx',fileblob:bytes.toString('base64'),mimetype:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}]})},32768,15000,signal)
 if(!reply.ok){if([400,401,403,422].includes(reply.status))return false;throw Error('bi_mail_outcome_unknown')}
 let data;try{data=JSON.parse(reply.bytes.toString('utf8'))}catch{throw Error('bi_mail_outcome_unknown')}
 if(data?.data?.succeeded===to.length&&data?.data?.failed===0)return true
 throw Error('bi_mail_outcome_unknown')
}
