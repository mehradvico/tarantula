import type { JourneyReport, JourneyStep } from '~/utils/journey'

function step(
  page: string, sessions: number, pending: number, errors: JourneyStep['errors'] = [], next: JourneyStep[] = [],
): JourneyStep {
  const continued = next.reduce((sum, item) => sum + item.sessions, 0)
  return {
    page, sessions, continued, pending, exited: sessions - pending - continued,
    errorSessions: errors.reduce((sum, error) => sum + error.sessions, 0),
    errors, next, otherNext: 0,
    interactions: page === '/checkout' ? [{ name: '$click', sessions: 45 }, { name: 'begin_checkout', sessions: 38 }]
      : [{ name: '$click', sessions: Math.floor(sessions * 0.67) }],
  }
}

const checkout = step('/checkout', 52, 4, [
  { name: 'payment_failed', sessions: 12 },
  { name: '$javascript_error', sessions: 3 },
], [step('/order/complete', 31, 1)])

export const journeyExample: JourneyReport = {
  from: '2026-01-12T00:00:00Z',
  until: '2026-01-13T00:00:00Z',
  sessions: 284,
  errorSessions: 21,
  otherEntries: 0,
  entries: [
    step('/', 230, 15, [], [
      step('/products', 171, 10, [{ name: '$javascript_error', sessions: 4 }], [
        step('/cart', 94, 8, [{ name: 'add_to_cart_failed', sessions: 2 }], [checkout]),
        step('/search', 20, 2),
      ]),
      step('/services', 28, 4, [], [step('/booking', 14, 3)]),
    ]),
    step('/offers', 54, 7, [], [step('/products', 34, 3)]),
  ],
}
