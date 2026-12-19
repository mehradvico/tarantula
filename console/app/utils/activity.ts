export interface ActivityCounts {
  visitors: number
  sessions: number
  pageViews: number
  events: number
  goalEvents: number
  goalSessions: number
}

export interface ActivityReport {
  firstDay: string
  today: string
  totals: ActivityCounts
  daily: { day: string; counts: ActivityCounts }[]
  eventTypes: { key: string; count: number }[]
  pages: { key: string; count: number }[]
}

export interface RetentionReport {
  today: string
  offsets: number[]
  cohorts: { day: string; visitors: number; returning: (number | null)[] }[]
}

export interface Goal { name: string; event: string }
export interface SavedGoal { id: string; revision: number; value: Goal }

export function isGoalEvent(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 64 && /^\$?[A-Za-z][A-Za-z0-9_.:-]*$/.test(value)
    && value !== '$heartbeat' && value !== '$page_engagement'
}
