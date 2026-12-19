export interface JourneyStep {
  page: string
  sessions: number
  continued: number
  exited: number
  pending: number
  errorSessions: number
  otherNext: number
  errors: { name: string; sessions: number }[]
  interactions?: { name: string; sessions: number }[]
  next: JourneyStep[]
}

export interface JourneyReport {
  from: string
  until: string
  sessions: number
  errorSessions: number
  otherEntries: number
  entries: JourneyStep[]
  startPage?: string | null
}

const errorLabels: Record<string, string> = {
  $javascript_error: 'خطای جاوااسکریپت',
  $unhandled_rejection: 'عملیات ناهمگام ناموفق',
  $error: 'خطای ثبت‌شده',
  api_error: 'خطای API',
  checkout_error: 'خطای تکمیل سفارش',
  checkout_failed: 'تکمیل سفارش ناموفق',
  payment_failed: 'پرداخت ناموفق',
  booking_payment_failed: 'پرداخت رزرو ناموفق',
  booking_failed: 'تکمیل رزرو ناموفق',
  booking_start_failed: 'شروع رزرو ناموفق',
  booking_slot_failed: 'انتخاب زمان رزرو ناموفق',
  view_service_failed: 'مشاهدهٔ خدمت ناموفق',
  add_to_cart_failed: 'افزودن به سبد ناموفق',
}

export function journeyErrorLabel(name: string) {
  return Object.hasOwn(errorLabels, name) ? errorLabels[name] : name
}

const interactionLabels: Record<string, string> = {
  $click: 'کلیک روی صفحه',
  $rageclick: 'کلیک‌های سریع تکراری',
  add_to_cart: 'افزودن به سبد',
  begin_checkout: 'شروع پرداخت',
  purchase: 'خرید ثبت‌شده',
  booking_started: 'شروع رزرو',
  booking_slot_selected: 'انتخاب زمان رزرو',
  booking_payment_started: 'شروع پرداخت رزرو',
  booking_paid: 'رزرو پرداخت‌شدهٔ ثبت‌شده',
  checkout_outcome_unknown: 'نتیجهٔ ثبت‌نشدهٔ درگاه',
}

export function journeyInteractionLabel(name: string) {
  return Object.hasOwn(interactionLabels, name) ? interactionLabels[name] : name
}

const pageLabels: Record<string, string> = {
  '/': 'صفحهٔ اصلی', '/products': 'کالاها', '/cart': 'سبد خرید', '/checkout': 'پرداخت',
  '/order/complete': 'پایان سفارش', '/services': 'خدمات', '/offers': 'پیشنهادها',
  '/booking': 'رزرو', '/search': 'جست‌وجو', '/store/basket': 'سبد خرید فروشگاه',
  '/store/basket/invoice': 'صورت‌حساب',
}

export function journeyPageLabel(page: string) {
  if (Object.hasOwn(pageLabels, page)) return pageLabels[page]
  return /^\/(?:store\/)?products\//.test(page) ? 'جزئیات کالا' : page
}
