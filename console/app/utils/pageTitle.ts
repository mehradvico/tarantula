/** Human-readable names for routes collected from the Pastil web app. */
const exactTitles: Record<string, string> = {
  '/': 'صفحه اصلی',
  '/store': 'فروشگاه',
  '/store/petshop': 'پت‌شاپ‌ها',
  '/store/products': 'محصولات',
  '/store/categories': 'دسته‌بندی محصولات',
  '/store/brands': 'برندها',
  '/store/basket': 'سبد خرید',
  '/store/basket/invoice': 'فاکتور خرید',
  '/store/cinema': 'ویدئوهای فروشگاه',
  '/store/recent': 'بازدیدهای اخیر',
  '/reserve': 'رزروها',
  '/orders': 'سفارش‌ها',
  '/basket': 'سبد خرید',
  '/basket/invoice': 'فاکتور خرید',
  '/payment': 'پرداخت',
  '/clinic': 'کلینیک‌ها',
  '/groomer': 'آرایشگاه‌ها',
  '/coach': 'مربیان',
  '/pansion': 'پانسیون‌ها',
  '/school': 'مدارس',
  '/profile': 'پروفایل',
  '/loginregister': 'ورود و ثبت‌نام',
  '/club': 'کلاب',
  '/ai': 'هوش مصنوعی',
  '/support': 'پشتیبانی',
  '/support/new': 'درخواست پشتیبانی',
  '/support/history': 'تاریخچه پشتیبانی',
  '/wallet': 'کیف پول',
  '/transportation': 'پت‌رسان',
  '/transportation/history': 'تاریخچه پت‌رسان',
  '/transportation/driver': 'رانندگان پت‌رسان',
  '/trip': 'سفرها',
  '/pet': 'پت‌ها',
  '/address': 'آدرس‌ها',
  '/address/add': 'افزودن آدرس',
  '/favorites': 'علاقه‌مندی‌ها',
  '/consultations': 'مشاوره‌ها',
  '/memories': 'خاطرات',
  '/reminder': 'یادآورها',
  '/about': 'درباره پاستیل',
  '/contact': 'تماس با ما',
  '/terms': 'قوانین و شرایط',
  '/offline': 'صفحه آفلاین',
  '/ads': 'آگهی‌ها',
  '/agencyrequest': 'درخواست نمایندگی',
  '/care-updates': 'پیگیری مراقبت',
  '/cargo': 'ارسال بار',
  '/companionprofile': 'پروفایل همراه',
  '/driverprofile': 'پروفایل راننده',
  '/driverrequest': 'درخواست راننده',
  '/insurancepackagesale': 'بسته‌های بیمه',
  '/match': 'همسان‌یابی',
  '/operator': 'پنل اپراتور',
  '/reminder': 'یادآورها',
  '/sellerprofile': 'پنل فروشنده',
  '/submitorder': 'ثبت سفارش',
  '/usercource': 'دوره‌های من',
}

const sectionTitles: Record<string, string> = {
  store: 'فروشگاه',
  reserve: 'رزروها',
  orders: 'سفارش‌ها',
  clinic: 'کلینیک‌ها',
  groomer: 'آرایشگاه‌ها',
  coach: 'مربیان',
  pansion: 'پانسیون‌ها',
  school: 'مدارس',
  support: 'پشتیبانی',
  transportation: 'پت‌رسان',
  trip: 'سفرها',
  pet: 'پت‌ها',
  services: 'خدمات',
  sellerprofile: 'پنل فروشنده',
  clinicprofile: 'پنل کلینیک',
  groomerprofile: 'پنل آرایشگاه',
  companionprofile: 'پروفایل همراه',
  driverprofile: 'پروفایل راننده',
  consultations: 'مشاوره‌ها',
  address: 'آدرس‌ها',
  ads: 'آگهی‌ها',
  call: 'تماس',
  cargo: 'ارسال بار',
  'companion-chat': 'گفتگوی همراه',
  companioninsurancepackage: 'بسته‌های بیمه',
  doctor: 'پزشک',
  insurancepackagesale: 'بسته‌های بیمه',
  location: 'انتخاب موقعیت',
  match: 'همسان‌یابی',
  'online-chat': 'گفتگوی آنلاین',
  pethistory: 'تاریخچه پت',
  reminder: 'یادآورها',
}

export function pageTitle(path: string): string {
  const route = (path.split(/[?#]/, 1)[0] || '/').replace(/\/+$/, '').toLowerCase() || '/'
  if (exactTitles[route]) return exactTitles[route]

  if (route.startsWith('/store/products/') || route.startsWith('/store/product/')) return 'جزئیات محصول'
  if (route.startsWith('/store/petshop/')) return 'صفحه پت‌شاپ'
  if (route.startsWith('/store/brands/')) return 'محصولات برند'
  if (route.startsWith('/store/basket/')) return 'سبد خرید'
  if (route.startsWith('/store/')) return 'فروشگاه'
  if (route.startsWith('/reserve/')) return 'جزئیات رزرو'
  if (route.startsWith('/orders/')) return 'جزئیات سفارش'
  if (route.startsWith('/clinic/')) return 'صفحه کلینیک'
  if (route.startsWith('/groomer/')) return 'صفحه آرایشگاه'
  if (route.startsWith('/coach/')) return 'صفحه مربی'
  if (route.startsWith('/pansion/')) return 'صفحه پانسیون'
  if (route.startsWith('/school/')) return 'صفحه مدرسه'

  const section = route.split('/')[1]
  return sectionTitles[section] ?? 'صفحه دیگر'
}
