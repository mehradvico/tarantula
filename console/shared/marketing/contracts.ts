import type {MarketingExperimentReport} from './experiments.ts'
export type Nullable<T> = T | null
export type MarketingSource = { id: string; available: boolean; lastUpdatedAt: string | null; error: string | null }
export interface MarketingSession {
  id: string; anonymousId: string | null; userKey?: string | null; startedAt: string
  source: string | null; medium: string | null; campaign: string | null; content: string | null; term: string | null
  landingPage: string | null; device: string | null; city: string | null
}
export interface MarketingConversion {
  unattributedReason?: 'no_identity_link' | 'no_touch_in_window' | 'unknown_source' | 'sessions_unavailable' | null
  campaignMappingReason?: 'direct' | 'campaign_missing' | 'source_unknown' | null
  id: string; type: 'purchase' | 'booking_paid'; paymentId: string; paidAt: string
  orderId?: string | null; bookingId?: string | null; firstObservedPaidAt?: string | null
  userKey: string | null; sessionId: string | null; anonymousId: string | null
  source: string | null; medium: string | null; campaign: string | null; content: string | null; term: string | null
  landingPage: string | null; device: string | null; city: string | null; vendorKind: string | null
  vendorId: string | null; productId: string | null; serviceId: string | null; status: string | null
  completedAt: string | null; cancelledAt: string | null; firstPaidAt: string | null
  gross: number | null; discount: number | null; refund: number | null; netRevenue: number | null
  directCost: number | null; deliveryCost: number | null; paymentCost: number | null; vendorShare: number | null; contribution: number | null
}
export interface MarketingEvent { page?: string | null; device?: string | null; id: string; sessionId: string | null; occurredAt: string; name: string; vendorId: string | null; productId: string | null; serviceId: string | null; paymentId?: string | null; experiment?:string|null;variant?:string|null;revision?:number|null }
export interface MarketingFacts {
  from: string; to: string; timeZone: 'Asia/Tehran'; currency: 'IRT'; generatedAt: string
  sources: MarketingSource[]; conversions: MarketingConversion[]; sessions: MarketingSession[]; events: MarketingEvent[]; truncated: boolean
}
export interface AdSpendRow {
  date: string; platform: string; account: string; campaignId: string; adGroupId: string; adId: string
  source: string; medium: string; campaign: string; impressions: number; clicks: number; cost: number; currency: 'IRT'
}
export interface MarketingBudget { id: string; month: string; source: string; campaign: string; budget: number; salesTarget: number; bookingTarget: number }
export interface BusinessAnnotation { id: string; at: string; title: string; kind: 'campaign_start' | 'campaign_stop' | 'price' | 'release' | 'tracking' | 'outage' }
export interface DataIssue { id: string; reason: string; status: 'open' | 'investigating' | 'resolved'; note: string; updatedAt: string }
export interface MarketingWorkspace { spend: AdSpendRow[]; budgets: MarketingBudget[]; annotations: BusinessAnnotation[]; issues: DataIssue[] }
export interface MarketingFilters {
  from: string; to: string; source?: string; campaign?: string; device?: string; city?: string; vendorKind?: string; vendorId?: string
  groupBy: 'day' | 'week' | 'month'; compare: 'none' | 'previous_period' | 'previous_year'; attribution: 'first_touch' | 'last_non_direct'
}
export interface MarketingSummary {
  sessions: number; purchases: number; bookings: number; conversions: number; newCustomers: number | null
  spend: number | null; impressions: number | null; clicks: number | null; netRevenue: number | null; contribution: number | null; refunds: number | null
  cac: number | null; roas: number | null; aov: number | null; purchaseConversionRate: number | null; bookingConversionRate: number | null; ctr: number | null; cpc: number | null
}
export interface MarketingGroup extends MarketingSummary { key: string; label: string; source?: string; campaign?: string }
export interface FunnelStep { failureCount?:number|null; name: string; count: number; rate: number | null; dropOff: number | null }
export interface TrackingCoverage { page:string; device:string; pageViews:number; sessions:number; itemViews:number; cartAdds:number; checkouts:number; bookingStarts:number; bookingPayments:number; failures:number; coveredSessions:number; coverageRate:number|null }
export interface CohortRow { basis:'certified_first_payment'|'first_observed_payment'; month: string; horizon: 30 | 60 | 90; customers: number; eligibleCustomers: number; repeatCustomers: number | null; repeatRate: number | null; netLtv: number | null; contributionLtv: number | null }
export interface BudgetProgress extends MarketingBudget { actualSpend: number | null; sales: number; bookings: number; spendRate: number | null; salesRate: number | null; bookingRate: number | null; expectedSpendRate: number; overPace: boolean }
export interface MetricChange { absolute: number | null; percent: number | null }
export interface MarketingReport {
  experiments?: MarketingExperimentReport
  filters: MarketingFilters; overview: MarketingSummary
  comparison: { from: string; to: string; summary: MarketingSummary; changes: Record<string, MetricChange>; sources: MarketingSource[]; truncated: boolean } | null
  trend: MarketingGroup[]; campaigns: MarketingGroup[]; economics: MarketingGroup[]
  funnels: { purchase: FunnelStep[]; booking: FunnelStep[] }; cohorts: CohortRow[]; budgets: BudgetProgress[]
  quality: { unclassifiedFailures:number; failureEvents: number; trackingCoverage: TrackingCoverage[]; warnings: string[]; sources: MarketingSource[]; unattributedConversions: number; missingPurchaseEvents: number; missingBookingEvents: number; knownSourceRate: number | null; attributionRate: number | null; issues: DataIssue[] }
  annotations: BusinessAnnotation[]; details: { conversions: MarketingConversion[]; sessions: MarketingSession[] }
}
export interface MarketingReportOptions { budgets?: MarketingBudget[]; annotations?: BusinessAnnotation[]; issues?: DataIssue[]; comparisonFacts?: MarketingFacts; independentCommerceCoverage?: boolean }
export interface SpendImportResult { rows: AdSpendRow[]; errors: { row: number; field: string; message: string }[] }

