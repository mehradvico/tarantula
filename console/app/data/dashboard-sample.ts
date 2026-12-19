import type { ProductAnalytics, SalesReport } from '~/utils/dashboard'

const start = Date.UTC(2026, 11, 10)
const until = Date.UTC(2026, 11, 17)
const day = 86_400_000
const iso = (value: number) => new Date(value).toISOString()
const count = (rows: [string, number][]) => rows.map(([key, sessions]) => ({ key, sessions }))

export const dashboardBehaviorSample: ProductAnalytics = {
  from: iso(start), until: iso(until), sessions: 1248, purchases: 72, checkouts: 164,
  checkoutPurchases: 64, pendingCheckouts: 12,
  funnel: count([['view_item', 864], ['add_to_cart', 316], ['begin_checkout', 149], ['purchase', 59]]),
  checkoutOutcomes: count([['no_signal', 35], ['payment_failed', 19], ['checkout_failed', 11], ['shipping_cost', 9], ['technical_error', 8], ['outcome_unknown', 6]]),
  preCheckoutIssues: count([['add_to_cart_failed', 14], ['view_item_failed', 4]]),
  booking: {
    paidBookings: 29, paymentStarts: 62, completedPayments: 27, pendingPayments: 5,
    funnel: count([['view_service', 197], ['booking_started', 94], ['booking_slot_selected', 73], ['booking_payment_started', 57], ['booking_paid', 23]]),
    outcomes: count([['no_signal', 14], ['payment_failed', 8], ['checkout_failed', 4], ['outcome_unknown', 2], ['technical_error', 2]]),
    prePaymentIssues: count([['booking_slot_failed', 11], ['booking_start_failed', 6], ['view_service_failed', 5], ['booking_failed', 4]]),
  },
  features: [
    { key: 'search', purchasing: 51, nonPurchasing: 627 },
    { key: 'product', purchasing: 65, nonPurchasing: 799 },
    { key: 'cart', purchasing: 64, nonPurchasing: 320 },
    { key: 'wishlist', purchasing: 14, nonPurchasing: 106 },
    { key: 'service', purchasing: 6, nonPurchasing: 191 },
    { key: 'checkout', purchasing: 64, nonPurchasing: 100 },
  ],
  timeline: [
    [110, 12, 4], [151, 20, 7], [138, 13, 6], [221, 31, 15], [170, 23, 8], [204, 27, 16], [254, 38, 16],
  ].map(([sessions, checkouts, purchases], index) => ({
    start: iso(start + day * index), sessions: sessions!, checkouts: checkouts!, purchases: purchases!,
  })),
  countries: count([['IR', 953], ['DE', 80], ['unknown', 70], ['TR', 40], ['US', 34], ['GB', 27], ['CA', 22], ['SE', 12], ['AE', 10]]),
}

export const dashboardSalesSample: SalesReport = {
  until: iso(until).slice(0, 10),
  vendorRating: 4.3,
  ratingCount: 1237,
  days: Array.from({ length: 180 }, (_, index) => {
    const orders = Math.round(14 + index / 9 + 7 * Math.sin(index * 0.9))
    const reservations = Math.round(9 + index / 17 + 5 * Math.cos(index * 1.1))
    return {
      day: iso(until - (180 - index) * day).slice(0, 10), orders, reservations,
      sales: orders * (480_000 + (index % 11) * 34_000),
      reservationSales: reservations * (330_000 + (index % 7) * 29_000),
    }
  }),
}
