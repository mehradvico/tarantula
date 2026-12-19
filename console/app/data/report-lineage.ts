type Node = { label: string; detail: string; technical?: string; link?: string }
type Flow = { title: string; stages: { kind: string; nodes: Node[] }[] }

export const REPORT_FLOWS: Record<'behavior' | 'vendors' | 'sales', Flow> = {
  behavior: {
    title: 'رفتار و تبدیل خرید',
    stages: [
      { kind: 'منبع رویداد', nodes: [{ label: 'رفتار ثبت‌شده در وب‌اپ', detail: 'بازدیدها و تعامل‌هایی که SDK با رضایت کاربر دریافت کرده است.', technical: 'tarantula.events' }] },
      { kind: 'روش محاسبه', nodes: [{ label: 'گروه‌بندی به نشست', detail: 'رویدادها بر اساس نشست و زمان مرتب می‌شوند. قیف خرید مراحل را به ترتیب می‌شمارد.', technical: '/v1/product-analytics' }] },
      { kind: 'شاخص', nodes: [
        { label: 'ریزش و خطا', detail: 'نشست‌های پایان‌یافته و خطاهای هر صفحه، به تفکیک شاخهٔ بازدید.', technical: '/v1/journey', link: '/journey' },
        { label: 'تبدیل خرید', detail: 'سهم نشست‌هایی که رویداد خرید دارند. خرید ثبت‌شده در رویداد می‌تواند با فروش مالی متفاوت باشد.', link: '/#product-heading' },
        { label: 'اثر کمپین', detail: 'تعداد نشست‌های برچسب‌دار و خرید پس از اولین برچسب در همان نشست.', link: '/campaigns#campaign-report' },
      ] },
      { kind: 'گزارش', nodes: [{ label: 'نمای کلی پاستیل', detail: 'قیف، استفاده از قابلیت‌ها و مسیرهای بازدید.', link: '/' }] },
    ],
  },
  vendors: {
    title: 'Vendor و شهر',
    stages: [
      { kind: 'نمای SQL', nodes: [
        { label: 'Vendorها', detail: 'نوع، نام عمومی، شناسهٔ شهر، وضعیت و امتیاز.', technical: 'tarantula.Vendors' },
        { label: 'شهرها', detail: 'نام شهر با شناسهٔ شهر Vendor پیوند می‌خورد.', technical: 'tarantula.Cities' },
      ] },
      { kind: 'روش محاسبه', nodes: [{ label: 'گزارش فقط‌خواندنی Vendor', detail: 'وضعیت Vendorها و فروش ثبت‌شده در ۳۰ روز اخیر از نماهای فروش و رزرو می‌آیند.', technical: '/v1/business/vendors' }] },
      { kind: 'شاخص', nodes: [
        { label: 'Vendorهای فعال و قابل‌نمایش', detail: 'تعداد Vendorهای فعال که در سایت نمایش داده می‌شوند.', link: '/bi?view=sql&report=vendors-by-city' },
        { label: 'علامت‌های نیاز به توجه', detail: 'تأییدنشده، غیرفعال، پنهان، بی‌فروش و امتیاز پایین از هم جدا نمایش داده می‌شوند.', link: '/vendors' },
      ] },
      { kind: 'گزارش', nodes: [{ label: 'کاوش فهرست Vendor', detail: 'فیلتر بر اساس نوع و شهر، گروه‌بندی و خروجی CSV.', link: '/explore?source=vendors' }] },
    ],
  },
  sales: {
    title: 'فروش و رزرو',
    stages: [
      { kind: 'نمای SQL', nodes: [
        { label: 'سفارش کالا', detail: 'زمان ایجاد، وضعیت پرداخت و مبلغ سفارش.', technical: 'tarantula.ShopOrders' },
        { label: 'رزرو خدمت', detail: 'زمان ثبت، وضعیت رزرو و مبلغ.', technical: 'tarantula.Reserves' },
      ] },
      { kind: 'روش محاسبه', nodes: [{ label: 'تجمیع فروش روزانه', detail: 'تعداد و مبلغ سفارش و رزرو به تفکیک روز کامل و نوع تراکنش.', technical: '/v1/business/sales' }] },
      { kind: 'شاخص', nodes: [{ label: 'فروش کالا و رزرو خدمت', detail: 'مبلغ ناخالص و تعداد تراکنش‌ها در دورهٔ انتخاب‌شده.', link: '/bi?view=sql&report=paid-orders-by-day' }] },
      { kind: 'گزارش', nodes: [{ label: 'عملکرد فروش پاستیل', detail: 'مقایسهٔ بازه، هدف فروش و نمودار تفکیک کالا و خدمات.', link: '/#sales-heading' }] },
    ],
  },
}
