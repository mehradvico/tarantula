import { KIND_LABEL, SIGNAL_LABEL, SOURCE_LABEL, type UsersReport, type VendorsReport } from '~/composables/useBusiness'
import { eventLabels, type ProductAnalytics, type SalesReport } from './dashboard'

type Value = string | number | null
export type AnalysisRow = Record<string, Value>
export interface Field { key: string; label: string; numeric?: boolean; suffix?: string }
type Source<T> = {
  label: string
  description: string
  section: 'users' | 'vendors' | 'sales' | 'events'
  fields: Field[]
  rows: (report: T) => AnalysisRow[]
}

const signup: Source<UsersReport> = {
  label: 'ثبت‌نام روزانه',
  description: 'تعداد ثبت‌نام در هر روز از گزارش ۳۰ روز اخیر پاستیل. هر ردیف یک روز است.',
  section: 'users',
  fields: [{ key: 'day', label: 'تاریخ میلادی' }, { key: 'count', label: 'تعداد ثبت‌نام', numeric: true }],
  rows: report => report.signups30Days.map(row => ({ ...row })),
}

const sources: Source<UsersReport> = {
  label: 'منابع ثبت‌نام',
  description: 'تعداد User به تفکیک منبع ثبت‌شده در حساب. هر ردیف یک منبع است.',
  section: 'users',
  fields: [{ key: 'source', label: 'منبع ثبت‌نام' }, { key: 'users', label: 'تعداد User', numeric: true }],
  rows: report => report.sources.map(row => ({ source: SOURCE_LABEL[row.name] ?? row.name, users: row.users })),
}

const buyers: Source<UsersReport> = {
  label: 'خریداران برتر',
  description: 'حداکثر ۲۰ User با بیشترین مبلغ خرید و رزرو ثبت‌شده تا امروز. هر ردیف یک شناسه است.',
  section: 'users',
  fields: [
    { key: 'id', label: 'شناسه User' },
    { key: 'purchases', label: 'تعداد خرید', numeric: true },
    { key: 'spent', label: 'جمع خرید', numeric: true, suffix: 'تومان' },
  ],
  rows: report => report.topSpenders.map(row => ({ id: String(row.userId), purchases: row.purchases, spent: row.spent })),
}

const yesNo = (value: boolean | null) => value === null ? null : value ? 'بله' : 'خیر'
const vendors: Source<VendorsReport> = {
  label: 'فهرست Vendor',
  description: 'وضعیت فعلی Vendorها و خرید یا رزرو قطعی منتسب به آن‌ها در ۳۰ روز اخیر. هر ردیف یک Vendor است.',
  section: 'vendors',
  fields: [
    { key: 'name', label: 'نام Vendor' },
    { key: 'kind', label: 'نوع' },
    { key: 'city', label: 'شهر' },
    { key: 'amount', label: 'مبلغ ۳۰ روز', numeric: true, suffix: 'تومان' },
    { key: 'sales', label: 'تعداد فروش ۳۰ روز', numeric: true },
    { key: 'rating', label: 'امتیاز', numeric: true },
    { key: 'attention', label: 'نیازمند توجه' },
    { key: 'id', label: 'شناسه Vendor' },
    { key: 'active', label: 'فعال' },
    { key: 'approved', label: 'تأییدشده' },
    { key: 'visible', label: 'نمایان در سایت' },
    { key: 'ratingCount', label: 'تعداد امتیازها', numeric: true },
    { key: 'signals', label: 'علت نیاز به بررسی' },
  ],
  rows: report => report.vendors.map(({ facts, signals }) => ({
    id: String(facts.id),
    name: facts.name || null,
    kind: KIND_LABEL[facts.kind] ?? facts.kind,
    city: facts.city,
    amount: facts.kind === 'school' ? null : facts.sales30DaysAmount,
    sales: facts.kind === 'school' ? null : facts.sales30DaysCount,
    rating: facts.ratingCount ? facts.rating : null,
    ratingCount: facts.ratingCount,
    attention: yesNo(signals.length > 0),
    active: yesNo(facts.active),
    approved: yesNo(facts.approved),
    visible: yesNo(facts.showToSite),
    signals: signals.map(signal => SIGNAL_LABEL[signal] ?? signal).join('، ') || null,
  })),
}

const sales: Source<SalesReport> = {
  label: 'خرید و رزرو روزانه',
  description: 'خرید و رزرو پرداخت‌شده از پایگاه تجاری پاستیل، به تفکیک روز.',
  section: 'sales',
  fields: [
    { key: 'day', label: 'تاریخ میلادی' },
    { key: 'orders', label: 'خرید', numeric: true },
    { key: 'sales', label: 'مبلغ خرید', numeric: true, suffix: 'تومان' },
    { key: 'reservations', label: 'رزرو', numeric: true },
    { key: 'reservationSales', label: 'مبلغ رزرو', numeric: true, suffix: 'تومان' },
  ],
  rows: report => report.days.map(row => ({ ...row })),
}

const campaigns: Source<ProductAnalytics> = {
  label: 'کمپین‌های UTM',
  description: 'نشست و خرید ثبت‌شده به تفکیک منبع، رسانه و کمپین در ۲۴ ساعت اخیر.',
  section: 'events',
  fields: [
    { key: 'source', label: 'منبع' }, { key: 'medium', label: 'رسانه' }, { key: 'campaign', label: 'کمپین' },
    { key: 'sessions', label: 'نشست', numeric: true }, { key: 'purchases', label: 'خرید', numeric: true },
  ],
  rows: report => (report.campaigns ?? []).map(row => ({ ...row })),
}

const usage: Source<ProductAnalytics> = {
  label: 'استفاده از امکانات',
  description: 'استفاده از هر قابلیت در نشست‌های دارای خرید و نشست‌های بدون خرید در ۲۴ ساعت اخیر.',
  section: 'events',
  fields: [
    { key: 'feature', label: 'قابلیت' },
    { key: 'purchasing', label: 'نشست دارای خرید', numeric: true },
    { key: 'nonPurchasing', label: 'نشست بدون خرید', numeric: true },
  ],
  rows: report => report.features.map(row => ({ feature: eventLabels[row.key] ?? row.key, purchasing: row.purchasing, nonPurchasing: row.nonPurchasing })),
}

export const SOURCES = { vendors, signup, sources, buyers, sales, campaigns, usage }
export interface AnalysisData { vendors?: VendorsReport; users?: UsersReport; sales?: SalesReport; events?: ProductAnalytics }
export type SourceId = keyof typeof SOURCES
export interface Filter { field: string; value: string }
export interface Analysis {
  source: SourceId
  filters: Filter[]
  group: string
  metric: string
  view: 'table' | 'chart' | 'line' | 'pie'
}

export function sourceRows(id: SourceId, data: AnalysisData) {
  if (id === 'vendors') return data.vendors ? SOURCES.vendors.rows(data.vendors) : []
  if (id === 'sales') return data.sales ? SOURCES.sales.rows(data.sales) : []
  if (id === 'campaigns' || id === 'usage') return data.events ? SOURCES[id].rows(data.events) : []
  return data.users ? SOURCES[id].rows(data.users) : []
}

export async function fetchAnalysisData(id: SourceId, signal?: AbortSignal): Promise<AnalysisData> {
  const section = SOURCES[id].section
  if (section === 'events') return { events: await $fetch<ProductAnalytics>('/api/product-analytics', { query: { hours: 24 }, signal }) }
  if (section === 'vendors') return { vendors: await $fetch<VendorsReport>('/api/business/vendors', { signal }) }
  if (section === 'sales') return { sales: await $fetch<SalesReport>('/api/business/sales', { signal }) }
  return { users: await $fetch<UsersReport>('/api/business/users', { signal }) }
}

export function isSource(value: unknown): value is SourceId {
  return typeof value === 'string' && Object.hasOwn(SOURCES, value)
}

export function newAnalysis(source: SourceId = 'vendors'): Analysis {
  return { source, filters: [], group: '', metric: 'row-count', view: 'table' }
}

const normalize = (value: Value | undefined) => String(value ?? '')
  .trim()
  .toLocaleLowerCase('fa')
  .replaceAll('ي', 'ی')
  .replaceAll('ك', 'ک')
  .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))

export function runAnalysis(rows: AnalysisRow[], analysis: Analysis) {
  const filtered = rows.filter(row => analysis.filters.every(filter => {
    const value = normalize(filter.value)
    if (!value) return true
    const field = SOURCES[analysis.source].fields.find(field => field.key === filter.field)
    const actual = normalize(row[filter.field])
    return field?.numeric || filter.field === 'id' ? actual === value : actual.includes(value)
  }))
  const grouped = new Map<Value, AnalysisRow[]>()
  if (analysis.group) {
    for (const row of filtered) {
      const key = row[analysis.group] ?? null
      const current = grouped.get(key)
      if (current) current.push(row)
      else grouped.set(key, [row])
    }
  }
  const groups = Array.from(grouped, ([key, rows]) => {
    const value = analysis.metric === 'row-count'
      ? rows.length
      : rows.reduce<number | null>((sum, row) => {
          const value = row[analysis.metric]
          return typeof value === 'number' ? (sum ?? 0) + value : sum
        }, null)
    return { key, rows, value }
  })
  return { filtered, groups }
}

export function toCsv(fields: Field[], rows: AnalysisRow[]) {
  function cell(value: Value | undefined) {
    const text = String(value ?? '')
    const safe = typeof value === 'string' && /^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }

  return '\uFEFF' + [
    fields.map(field => cell(field.suffix ? `${field.label} (${field.suffix})` : field.label)),
    ...rows.map(row => fields.map(field => cell(row[field.key]))),
  ].map(row => row.join(',')).join('\r\n')
}
