import { bucket, completeSum, shiftDay, sourceAvailable, tehranDay } from './analytics.ts'
import type { MarketingConversion, MarketingReport } from './contracts.ts'

export interface CommercePeriod {
  key: string
  purchases: number | null
  bookings: number | null
  revenue: number | null
  missingRevenue: number | null
  revenueByKind: Record<string, number | null> | null
}

const vendorKinds = new Set(['store', 'clinic', 'groomer', 'coach', 'pansion', 'school'])

function vendorKind(item: MarketingConversion) {
  const kind = item.vendorKind?.toLowerCase() ?? ''
  return vendorKinds.has(kind) ? kind : 'unknown'
}

function recordedRevenue(rows: MarketingConversion[]) {
  const known = rows.filter(item => item.netRevenue !== null)
  return {
    revenue: rows.length && !known.length ? null : completeSum(known, item => item.netRevenue),
    missingRevenue: rows.length - known.length,
  }
}

export function overviewCommerceReport(report: MarketingReport, truncated: boolean) {
  const { filters, comparison, trend, quality } = report
  const purchasesAvailable = sourceAvailable(quality, 'purchases')
  const bookingsAvailable = sourceAvailable(quality, 'bookings')
  const complete = purchasesAvailable && bookingsAvailable && !truncated
  const buckets = new Set<string>()
  for (let day = filters.from; day <= filters.to; day = shiftDay(day, 1)) {
    buckets.add(bucket(day, filters.groupBy))
  }
  const byPeriod = new Map(trend.map(row => [row.key, row]))
  const counts = new Map<string, number>()
  const paymentsByPeriod = new Map<string, Map<string, MarketingConversion[]>>()
  if (complete) {
    for (const item of report.details.conversions) {
      const kind = vendorKind(item)
      counts.set(kind, (counts.get(kind) ?? 0) + 1)
      const period = bucket(tehranDay(item.paidAt), filters.groupBy)
      let categories = paymentsByPeriod.get(period)
      if (!categories) {
        categories = new Map()
        paymentsByPeriod.set(period, categories)
      }
      const rows = categories.get(kind)
      if (rows) rows.push(item)
      else categories.set(kind, [item])
    }
  }
  const totals = complete ? recordedRevenue(report.details.conversions) : { revenue: null, missingRevenue: null }
  const periods: CommercePeriod[] = Array.from(buckets, key => {
    const row = byPeriod.get(key)
    const categories = Array.from(paymentsByPeriod.get(key) ?? [])
    const recorded = complete
      ? recordedRevenue(categories.flatMap(([, payments]) => payments))
      : { revenue: null, missingRevenue: null }
    return {
      key,
      purchases: purchasesAvailable ? row?.purchases ?? (truncated ? null : 0) : null,
      bookings: bookingsAvailable ? row?.bookings ?? (truncated ? null : 0) : null,
      ...recorded,
      revenueByKind: complete ? Object.fromEntries(categories.map(([kind, payments]) => [kind, recordedRevenue(payments).revenue])) : null,
    }
  })
  return {
    from: filters.from,
    to: filters.to,
    groupBy: filters.groupBy,
    periods,
    complete,
    ...totals,
    previousRevenue: totals.missingRevenue === 0 ? comparison?.summary.netRevenue ?? null : null,
    revenueChange: totals.missingRevenue === 0 ? comparison?.changes.netRevenue?.percent ?? null : null,
    categories: Array.from(counts, ([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count),
    goals: report.budgets.filter(goal => goal.salesTarget > 0).map(goal => ({
      id: goal.id,
      month: goal.month,
      source: goal.source,
      campaign: goal.campaign,
      target: goal.salesTarget,
      actual: goal.salesRate === null ? null : goal.sales,
    })),
  }
}

export type OverviewCommerceReport = ReturnType<typeof overviewCommerceReport>
