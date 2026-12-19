import { marketingDate, safeMarketingString } from '../marketing/validation.ts'
export const historyDatasets = ['users', 'orders', 'bookings', 'payments'] as const
export type HistoryDataset = typeof historyDatasets[number]
export type HistoryEvidence = 'applied' | 'legacy_success' | 'recorded_paid' | 'recorded' | 'test' | 'failed' | 'pending'
export interface HistoryQuery { dataset: HistoryDataset; from: string | null; to: string | null; userId: string | null; after: string | null; take: number }
export interface HistoryRow { id: string; userKey: string | null; createdAt: string | null; paidAt: string | null; kind: string | null; vendorId: string | null; targetId: string | null; status: string; isPaid: boolean | null; amount: number | null; evidence: HistoryEvidence }
export interface HistoryReport { query: HistoryQuery; total: number; paidCount: number; appliedCount: number; legacyCount: number; unknownAmountCount: number; oldestAt: string | null; newestAt: string | null; rows: HistoryRow[]; nextCursor: string | null; generatedAt: string; currency: 'IRT'; timeZone: 'Asia/Tehran' }
function object(raw: unknown): Record<string, unknown> { if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('invalid_history'); return raw as Record<string, unknown> }
function keys(raw: Record<string, unknown>, allowed: string[]) { if (Object.keys(raw).some(key => !allowed.includes(key))) throw Error('invalid_history') }
function positiveId(raw: unknown): string { if (typeof raw !== 'string' || !/^[1-9]\d{0,18}$/.test(raw) || raw.length === 19 && raw > '9223372036854775807') throw Error('invalid_history'); return raw }
/** Business keys are bounded ASCII IDs. A Jalali timestamp order ID can contain phone-shaped digits. Never use this for free text. */
export function historyIdentifier(raw: unknown): string {
 if (typeof raw !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9:_-]{0,159}$/.test(raw)) throw Error('invalid_history')
 if (/^(?:purchase:)?1[34]\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:[01]\d|2[0-3])[0-5]\d[0-5]\d\d{2}$/.test(raw)) return raw
 return safeMarketingString(raw,160)
}
export function parseHistoryQuery(raw: unknown): HistoryQuery {
 const x=object(raw); keys(x,['dataset','from','to','userId','after','take'])
 if (!historyDatasets.includes(x.dataset as HistoryDataset)) throw Error('invalid_history')
 const from=x.from == null || x.from === '' ? null : marketingDate(x.from),to=x.to == null || x.to === '' ? null : marketingDate(x.to)
 if (from==='0001-01-01' || to==='9999-12-31') throw Error('invalid_history')
 if ((from === null) !== (to === null) || from !== null && to! < from) throw Error('invalid_history')
 const take=x.take === undefined ? 100 : typeof x.take === 'string' && /^\d{1,3}$/.test(x.take) ? Number(x.take) : x.take
 if (typeof take !== 'number' || !Number.isSafeInteger(take) || take<1 || take>250) throw Error('invalid_history')
 return {dataset:x.dataset as HistoryDataset,from,to,userId:x.userId == null || x.userId === '' ? null : positiveId(x.userId),after:x.after == null || x.after === '' ? null : historyIdentifier(x.after),take}
}
function timestamp(raw: unknown): string { if (typeof raw !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,7})?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(raw) || !Number.isFinite(Date.parse(raw))) throw Error('invalid_history'); marketingDate(raw.slice(0,10)); return raw }
const nullableTime=(raw:unknown)=>raw===null?null:timestamp(raw)
const nullableId=(raw:unknown)=>raw===null?null:historyIdentifier(raw)
function count(raw: unknown): number { if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw<0) throw Error('invalid_history'); return raw }
export function parseHistoryReport(raw: unknown): HistoryReport {
 const x=object(raw); keys(x,['query','total','paidCount','appliedCount','legacyCount','unknownAmountCount','oldestAt','newestAt','rows','nextCursor','generatedAt','currency','timeZone'])
 const query=parseHistoryQuery(x.query)
 if (x.currency !== 'IRT' || x.timeZone !== 'Asia/Tehran' || !Array.isArray(x.rows) || x.rows.length>query.take) throw Error('invalid_history')
 const rows=x.rows.map(raw=>{const r=object(raw); keys(r,['id','userKey','createdAt','paidAt','kind','vendorId','targetId','status','isPaid','amount','evidence'])
  if (r.userKey!==null && (typeof r.userKey!=='string' || !/^[a-f0-9]{64}$/i.test(r.userKey))) throw Error('invalid_history')
  if (r.isPaid!==null && typeof r.isPaid!=='boolean' || r.amount!==null && (typeof r.amount!=='number' || !Number.isFinite(r.amount) || Math.abs(r.amount)>Number.MAX_SAFE_INTEGER)) throw Error('invalid_history')
  if (!['applied','legacy_success','recorded_paid','recorded','test','failed','pending'].includes(String(r.evidence))) throw Error('invalid_history')
  return {id:historyIdentifier(r.id),userKey:r.userKey as string|null,createdAt:nullableTime(r.createdAt),paidAt:nullableTime(r.paidAt),kind:r.kind===null?null:safeMarketingString(r.kind,80),vendorId:nullableId(r.vendorId),targetId:nullableId(r.targetId),status:safeMarketingString(r.status,80),isPaid:r.isPaid as boolean|null,amount:r.amount as number|null,evidence:r.evidence as HistoryEvidence}
 })
 const total=count(x.total),paidCount=count(x.paidCount),appliedCount=count(x.appliedCount),legacyCount=count(x.legacyCount),unknownAmountCount=count(x.unknownAmountCount)
 if ([paidCount,appliedCount,legacyCount,unknownAmountCount,rows.length].some(n=>n>total) || new Set(rows.map(r=>r.id)).size!==rows.length) throw Error('invalid_history')
 const nextCursor=nullableId(x.nextCursor); if(nextCursor!==null && (!rows.length || nextCursor!==rows[rows.length-1]!.id)) throw Error('invalid_history')
 return {query,total,paidCount,appliedCount,legacyCount,unknownAmountCount,oldestAt:nullableTime(x.oldestAt),newestAt:nullableTime(x.newestAt),rows,nextCursor,generatedAt:timestamp(x.generatedAt),currency:'IRT',timeZone:'Asia/Tehran'}
}


