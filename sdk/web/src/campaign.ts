/** Explicit public campaign labels only. Never send arbitrary query parameters. */
export function campaignProperties(href:string):Record<string,string>|null{
 let url:URL;try{url=new URL(href)}catch{return null}
 const read=(name:string)=>{const value=url.searchParams.get(name)?.trim()??'';return value.length<=120&&/^[\p{L}\p{N} _./+-]*$/u.test(value)&&!/[\d۰-۹٠-٩]{6,}/u.test(value)?value:''}
 const source=read('utm_source');if(!source)return null
 return {utm_source:source,utm_medium:read('utm_medium'),utm_campaign:read('utm_campaign'),utm_content:read('utm_content'),utm_term:read('utm_term'),...(read('utm_id')?{utm_id:read('utm_id')}:{})}
}
