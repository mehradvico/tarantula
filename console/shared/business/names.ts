export const businessNameKinds = ['store', 'clinic', 'groomer', 'coach', 'pansion', 'school'] as const
export type BusinessNameKind = typeof businessNameKinds[number]
export type BusinessNameType = 'user' | 'vendor' | 'product' | 'product_item' | 'service' | 'package' | 'booking'
export interface BusinessNameReference { type: BusinessNameType; id: string; kind?: BusinessNameKind; vendorId?: string }
export interface BusinessNameEntry extends BusinessNameReference { name: string | null; status: 'resolved' | 'missing' | 'unavailable' }
export interface BusinessNamesReport { entries: BusinessNameEntry[] }

function object(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('invalid_name_reference')
  return raw as Record<string, unknown>
}
function positiveId(raw: unknown): raw is string {
  return typeof raw === 'string' && /^[1-9]\d{0,18}$/.test(raw) && (raw.length < 19 || raw <= '9223372036854775807')
}
export function parseBusinessNameReference(raw: unknown): BusinessNameReference {
  const r = object(raw)
  if (Object.keys(r).some(key => !['type', 'id', 'kind', 'vendorId'].includes(key))) throw Error('invalid_name_reference')
  if (!['user', 'vendor', 'product', 'product_item', 'service', 'package', 'booking'].includes(String(r.type))) throw Error('invalid_name_reference')
  if (!positiveId(r.id) && !(r.type === 'booking' && typeof r.id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r.id))) throw Error('invalid_name_reference')
  if (r.kind != null && !businessNameKinds.includes(r.kind as BusinessNameKind)) throw Error('invalid_name_reference')
  if (r.vendorId != null && !positiveId(r.vendorId)) throw Error('invalid_name_reference')
  if (['vendor', 'booking', 'service', 'package'].includes(String(r.type)) && !r.kind) throw Error('invalid_name_reference')
  if (['service', 'package'].includes(String(r.type)) && (!r.vendorId || r.kind === 'store')) throw Error('invalid_name_reference')
  if (['user', 'product', 'product_item'].includes(String(r.type)) && r.kind != null || r.type === 'user' && r.vendorId != null) throw Error('invalid_name_reference')
  return {type: r.type as BusinessNameType, id: r.id as string, ...(r.kind != null ? {kind: r.kind as BusinessNameKind} : {}), ...(r.vendorId != null ? {vendorId: r.vendorId as string} : {})}
}
export function businessNameKey(reference: BusinessNameReference): string {
  return JSON.stringify([reference.type, reference.id, reference.kind ?? null, reference.vendorId ?? null])
}
export function parseBusinessNameReferences(raw: unknown): BusinessNameReference[] {
  const request = object(raw)
  if (Object.keys(request).some(key => key !== 'references') || !Array.isArray(request.references) || request.references.length > 250) throw Error('invalid_name_references')
  return request.references.map(parseBusinessNameReference)
}
export function parseBusinessNamesReport(raw: unknown, requested: readonly BusinessNameReference[]): BusinessNamesReport {
  const report = object(raw)
  if (Object.keys(report).some(key => key !== 'entries') || !Array.isArray(report.entries) || report.entries.length !== requested.length) throw Error('invalid_names_report')
  return {entries: report.entries.map((item, index) => {
    const entry = object(item)
    if (Object.keys(entry).some(key => !['type', 'id', 'kind', 'vendorId', 'name', 'status'].includes(key))) throw Error('invalid_names_report')
    const reference = parseBusinessNameReference({type: entry.type, id: entry.id, ...(entry.kind != null ? {kind: entry.kind} : {}), ...(entry.vendorId != null ? {vendorId: entry.vendorId} : {})})
    if (businessNameKey(reference) !== businessNameKey(requested[index]!)) throw Error('invalid_names_report')
    if (!['resolved', 'missing', 'unavailable'].includes(String(entry.status))) throw Error('invalid_names_report')
    if (entry.status === 'resolved' ? typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 8192 || /[\u0000-\u001f\u007f]/.test(entry.name) : entry.name !== null) throw Error('invalid_names_report')
    return {...reference, name: entry.name as string | null, status: entry.status as BusinessNameEntry['status']}
  })}
}
