export interface Count {
  key: string
  sessions: number
}

export interface ProductBucket {
  start: string
  sessions: number
  checkouts: number
  purchases: number
}

export interface ProductAnalytics {
  from: string
  until: string
  sessions: number
  purchases: number
  checkouts: number
  checkoutPurchases: number
  pendingCheckouts: number
  funnel: Count[]
  checkoutOutcomes: Count[]
  features: { key: string; purchasing: number; nonPurchasing: number }[]
  timeline: ProductBucket[]
  countries: Count[]
  campaigns?: { source: string; medium: string; campaign: string; sessions: number; purchases: number }[]
  taggedSessions?: number
  preCheckoutIssues?: Count[]
  booking?: {
    paidBookings: number
    paymentStarts: number
    completedPayments: number
    pendingPayments: number
    funnel: Count[]
    outcomes: Count[]
    prePaymentIssues: Count[]
  }
}

export interface SalesDay {
  day: string
  orders: number
  sales: number
  reservations: number
  reservationSales: number
}

export interface SalesReport {
  until: string
  days: SalesDay[]
  vendorRating: number | null
  ratingCount: number
}

export const numbers = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 })
export const compact = new Intl.NumberFormat('fa-IR', { notation: 'compact', maximumFractionDigits: 1 })
export const dates = new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const hourDates = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
const percentages = new Intl.NumberFormat('fa-IR', { style: 'percent', maximumFractionDigits: 1 })
const regions = new Intl.DisplayNames('fa', { type: 'region' })

export const share = (part: number, total: number) => total ? percentages.format(part / total) : '—'
export const countryLabel = (code: string) => /^[A-Z]{2}$/.test(code) ? regions.of(code) ?? code : 'نامشخص'
export const dayLabel = (date: string) => dates.format(new Date(date))

export const eventLabels: Record<string, string> = {
  view_item: 'مشاهدهٔ کالا',
  add_to_cart: 'افزودن به سبد',
  begin_checkout: 'شروع پرداخت',
  purchase: 'خرید ثبت‌شده',
  view_service: 'مشاهدهٔ خدمت',
  booking_started: 'شروع رزرو',
  booking_slot_selected: 'انتخاب زمان رزرو',
  booking_payment_started: 'شروع پرداخت رزرو',
  booking_paid: 'رزرو پرداخت‌شدهٔ ثبت‌شده',
  search: 'جست‌وجو',
  product: 'مشاهدهٔ کالا',
  cart: 'سبد خرید',
  wishlist: 'علاقه‌مندی‌ها',
  service: 'مشاهده یا رزرو خدمت',
  checkout: 'شروع پرداخت',
  payment_failed: 'پرداخت ناموفق',
  checkout_failed: 'تکمیل سفارش ناموفق',
  outcome_unknown: 'نتیجهٔ درگاه نامشخص',
  technical_error: 'خطای فنی مشاهده‌شده پس از شروع پرداخت',
  no_signal: 'دلیل ثبت نشده',
  shipping_cost: 'هزینهٔ ارسال',
  price: 'قیمت کالا',
  delivery_time: 'زمان ارسال',
  payment_method: 'روش پرداخت',
  changed_mind: 'انصراف از خرید',
  other_feedback: 'دلیل دیگر اعلام‌شده',
  view_item_failed: 'نمایش کالا ناموفق',
  add_to_cart_failed: 'افزودن به سبد ناموفق',
  view_service_failed: 'نمایش خدمت ناموفق',
  booking_start_failed: 'شروع رزرو ناموفق',
  booking_slot_failed: 'انتخاب زمان ناموفق',
  booking_failed: 'ثبت رزرو ناموفق',
}
