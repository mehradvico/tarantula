export type BiSubscriptionZone = 'UTC' | 'Asia/Tehran'
export interface SubscriptionClock { hour: number; frequency: 'daily' | 'weekly'; timeZone?: BiSubscriptionZone }
function calendar(at: Date, zone: BiSubscriptionZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(at)
  const number = (type: string) => Number(parts.find(part => part.type === type)!.value)
  return { year: number('year'), month: number('month'), day: number('day'), hour: number('hour'), minute: number('minute'), second: number('second') }
}
/** Resolve a local HH:00 through Intl instead of assuming a fixed Tehran UTC offset. */
export function nextSubscriptionAt(clock: SubscriptionClock, now = new Date(), afterRun = false): string {
  if (!Number.isInteger(clock.hour) || clock.hour < 0 || clock.hour > 23 || !['daily', 'weekly'].includes(clock.frequency) || clock.timeZone !== undefined && !['UTC', 'Asia/Tehran'].includes(clock.timeZone) || !Number.isFinite(now.getTime())) throw Error('bi_invalid_subscription_time')
  const zone = clock.timeZone ?? 'UTC', local = calendar(now, zone)
  const atDay = (offset: number) => {
    const day = new Date(Date.UTC(local.year, local.month - 1, local.day + offset)), target = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), clock.hour)
    let instant = target
    for (let iteration = 0; iteration < 4; iteration++) { const actual = calendar(new Date(instant), zone), represented = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second); const correction = target - represented; instant += correction; if (!correction) break }
    const result = new Date(instant), actual = calendar(result, zone)
    if (actual.hour !== clock.hour || actual.minute !== 0 || actual.year !== day.getUTCFullYear() || actual.month !== day.getUTCMonth() + 1 || actual.day !== day.getUTCDate()) throw Error('bi_invalid_subscription_time')
    return result
  }
  // Existing subscriptions have always used UTC; retain that interpretation when timeZone is absent.
  const interval = clock.frequency === 'weekly' ? 7 : 1
  let candidate = atDay(afterRun ? interval : 0)
  if (candidate.getTime() <= now.getTime()) candidate = atDay(afterRun ? interval * 2 : 1)
  return candidate.toISOString()
}
