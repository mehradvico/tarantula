import {defaultExploreQuery,parseExploreQuery,type ExploreQuery} from '../reports/exploration.ts'
import type {BiModelSpec} from './types.ts'
export interface BiSuggestion{query:ExploreQuery;model?:BiModelSpec;explanation:string}
/** Deliberately deterministic supported-language interpretation, not an unconfigured LLM. Never executes. */
export function suggestBiQuestion(text:string):BiSuggestion{
 if(!text.trim()||text.length>500||/[\x00-\x1f\x7f]/.test(text))throw Error('bi_question_unsupported')
 const input=text.toLowerCase().replace(/[۰-۹٠-٩]/g,digit=>String(digit.charCodeAt(0)-(digit>='۰'?1776:1632))).replace(/ي/g,'ی').replace(/ك/g,'ک')
 if(/\b(delete|drop|update|insert|password|token|secret)\b/.test(input)||/رمز|گذرواژه|حذف کن/.test(input))throw Error('bi_question_unsupported')
 if(/(?:\b(?:revenue|price|duration|conversion|retention)\b)|درآمد|قیمت|مدت|نرخ تبدیل|ماندگاری/.test(input))throw Error('bi_question_unsupported')
 const periods=[...input.matchAll(/(\d+)\s*(?:days?\b|روز)/g)].map(match=>Number(match[1]));if(periods.some(days=>![7,30,90].includes(days))||new Set(periods).size>1)throw Error('bi_question_unsupported')
 const sales=/خرید|فروش|کالا|سفارش|product|order|sale/.test(input),booking=/رزرو|خدمت|کلینیک|آرایشگاه|booking|service|clinic/.test(input)
 const recognized=sales||booking||/بازدید|صفحه|رویداد|نشست|کشور|page|view|event|session|visitor|country/.test(input)
 if(!recognized||sales&&booking)throw Error('bi_question_unsupported')
 const dataset=sales?'product_sales':booking?'service_bookings':'events',query=defaultExploreQuery(dataset)
 query.days=/\b90\b/.test(input)?90:/\b30\b/.test(input)?30:7
 const daily=/روزانه|هر روز|daily|by day/.test(input)
 query.dimensions=[daily?'day':sales?'product':booking?'service':/کشور|country/.test(input)?'country':/رویداد|event/.test(input)?'event':/بازدیدکننده|visitor/.test(input)?'day':'page']
 query.measures=sales?(/واحد|تعداد کالا|units/.test(input)?['units']:['orders']):booking?['bookings']:/نشست|session/.test(input)?['sessions']:/بازدیدکننده|visitor|user/.test(input)?['users']:/رویداد|event/.test(input)?['events']:['page_views']
 const ratio=/به.?ازای|میانگین|average|per session|per order/.test(input)
 let expression=''
 if(ratio){if(sales){query.measures=['units','orders'];expression='main.units / main.orders'}else if(!booking){query.measures=/بازدید صفحه|page view/.test(input)?['page_views','sessions']:['events','sessions'];expression='main.'+query.measures[0]+' / main.sessions'}else throw Error('bi_question_unsupported')}
 if(dataset==='events'&&/ایران|\biran\b|country\s*[:=]\s*ir\b/.test(input))query.filters.push({field:'country',operator:'eq',value:'IR'})
 if(booking&&/کلینیک|clinic/.test(input))query.filters.push({field:'kind',operator:'eq',value:'clinic'})
 if(booking&&/آرایشگاه|groom/.test(input))query.filters.push({field:'kind',operator:'eq',value:'groomer'})
 query.sortBy=daily?'day':query.measures[0]!;query.descending=!daily&&!/کمترین|least|lowest|fewest/.test(input);query.limit=100
 const canonical=parseExploreQuery(query);if(!canonical)throw Error('bi_question_unsupported')
 const model:BiModelSpec|undefined=expression?{inputs:[{alias:'main',kind:'query',query:canonical}],joins:[],outputs:[...canonical.dimensions.map(field=>({id:field,label:field,field:'main.'+field,places:0})),{id:'ratio',label:'نسبت / Ratio',expression,places:4}],filters:[],sortBy:canonical.dimensions[0]!,descending:false,limit:100}:undefined
 return {query:canonical,...(model?{model}:{}),explanation:'bi_question_review_required'}
}
