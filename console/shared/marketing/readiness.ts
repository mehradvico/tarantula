import type { AdSpendRow, MarketingFilters, MarketingSource } from './contracts.ts'
export interface MarketingSourceDiagnostic { title: string; action: string; code: string | null }
/** Only public diagnostic codes are surfaced; arbitrary provider errors may contain configuration details. */
export function marketingSourceDiagnostic(source: Pick<MarketingSource, 'id' | 'error'>): MarketingSourceDiagnostic {
  const code = source.error && /^[a-z][a-z0-9_.:-]{0,100}$/.test(source.error) ? source.error : null
  const diagnostics: Record<string, [string, string]> = {
    identity_key_unavailable: ['کلید هویت پروژه در API موجود نیست.', 'کلید فقط‌خواندنی پروژه را در پیکربندی امن API بررسی کنید؛ مقدار کلید نباید در پنل یا رویداد ثبت شود.'],
    not_connected: ['منبع مالی پاستیل به API متصل نیست.', 'اتصال SQL فقط‌خواندنی پاستیل را روی سرور API تنظیم کنید؛ رمز اتصال در پنل وارد نمی‌شود.'],
    project_not_connected: ['برای این پروژه اتصال منبع مالی تعریف نشده است.', 'اتصال مالی فقط‌خواندنی همین پروژه باید در API تعریف شود؛ داده پروژه دیگری جایگزین نمی‌شود.'],
    view_unavailable: ['خواندن نمای مالی مارکتینگ انجام نشد.', 'در پایگاه داده مالی، وجود نمای tarantula.MarketingConversions، ستون‌های قرارداد و مجوز SELECT حساب فقط‌خواندنی را بررسی کنید. این کد به‌تنهایی مشخص نمی‌کند نما غایب است یا اتصال و مجوز مشکل دارد.'],
    read_unavailable: ['خواندن این منبع از ClickHouse انجام نشد.', 'اتصال ClickHouse، جدول رویدادها، مجوز خواندن و محدودیت زمان یا حجم پرس‌وجو را بررسی کنید؛ پس از اصلاح، گزارش را تازه‌سازی کنید.'],
    view_missing: ['نمای مالی مارکتینگ نصب نشده است.', 'اسکریپت آماده‌سازی نمای مالی را با مسئول پایگاه داده مرور و نصب کنید؛ حساب API فقط مجوز SELECT نیاز دارد.'],
    permission_denied: ['حساب اتصال مجوز خواندن منبع را ندارد.', 'مسئول پایگاه داده باید مجوز SELECT را فقط روی نماهای تحلیلی موردنیاز بدهد؛ مجوز نوشتن لازم نیست.'],
    connection_unavailable: ['اتصال به منبع برقرار نشد.', 'دسترسی شبکه و تنظیمات اتصال فقط‌خواندنی API را روی سرور بررسی کنید.'],
    sql_view_missing: ['نمای مالی موردنیاز در SQL موجود نیست.', 'مسئول پایگاه داده باید اسکریپت آماده‌سازی tarantula.MarketingConversions را در پایگاه صحیح نصب کند و سپس مجوز SELECT حساب فقط‌خواندنی را بررسی کند.'],
    sql_column_missing: ['ستون موردنیاز قرارداد مالی در SQL موجود نیست.', 'نسخه نمای tarantula.MarketingConversions و ستون‌های قرارداد را با نسخه API یکسان کنید؛ پس از نصب اسکریپت به‌روز، گزارش را دوباره دریافت کنید.'],
    sql_permission_denied: ['SQL اجازه خواندن نما را به حساب اتصال نمی‌دهد.', 'مسئول پایگاه داده باید SELECT روی نماهای تحلیلی لازم را به حساب فقط‌خواندنی API بدهد؛ مجوز نوشتن لازم نیست.'],
    sql_login_failed: ['ورود حساب اتصال مالی به SQL رد شده است.', 'اعتبار حساب فقط‌خواندنی و اطلاعات اتصال امن سرور API را بررسی کنید؛ رمز را در پنل یا لاگ عمومی وارد نکنید.'],
    sql_timeout: ['خواندن منبع مالی از مهلت مجاز گذشته است.', 'بازه گزارش را محدود و زمان پاسخ نمای مالی، نمایه‌ها و محدودیت پرس‌وجوی فقط‌خواندنی را بررسی کنید.'],
    sql_database_unavailable: ['پایگاه مالی برای حساب اتصال قابل دسترسی نیست.', 'نام پایگاه، وضعیت دسترس‌پذیری و مجوز اتصال حساب فقط‌خواندنی را روی سرور SQL بررسی کنید.'],
    sql_connection_failed: ['اتصال شبکه به SQL برقرار نشد یا قطع شد.', 'مسیر شبکه، نام میزبان، پورت و تنظیمات اتصال امن سرور API را بررسی کنید.'],
    sql_data_type_error: ['نوع یا دامنه یک مقدار مالی با قرارداد سازگار نیست.', 'تبدیل نوع و دامنه عددها و تاریخ‌ها را در نمای مالی اصلاح کنید؛ مبلغ نامعتبر نباید صفر جایگزین شود.'],
    sql_view_invalid: ['تعریف نمای مالی یا وابستگی آن در SQL نامعتبر است.', 'مسئول پایگاه داده باید تعریف نما و جدول‌ها یا ستون‌های وابسته را با اسکریپت نسخه فعلی اصلاح کند.'],
    sql_read_failed: ['SQL هنگام خواندن منبع مالی خطا داده است.', 'کد تشخیصی را همراه لاگ خصوصی سرور به مسئول پایگاه داده بدهید؛ این کد علت جزئی‌تر را مشخص نمی‌کند.'],
    commerce_mapping_failed: ['تبدیل ردیف مالی به قرارداد مارکتینگ انجام نشد.', 'نوع، مقدار و نام ستون‌های نمای مالی را با قرارداد API تطبیق دهید؛ مبلغ یا تاریخ ناسازگار را در منبع اصلاح کنید.'],
    commerce_read_failed: ['خواندن منبع مالی با خطای داخلی متوقف شده است.', 'لاگ خصوصی API و وضعیت اتصال مالی را بررسی کنید؛ کد به‌تنهایی نبود فروش یا نبود نما را ثابت نمی‌کند.'],
  }
  if (code && diagnostics[code]) return { title: diagnostics[code][0], action: diagnostics[code][1], code }
  return { title: source.error ? 'منبع با خطای تشخیص‌داده‌نشده پاسخ داده است.' : 'کد خطا برای این منبع گزارش نشده است.', action: 'کد تشخیصی و لاگ سرور را با مسئول اتصال بررسی کنید؛ نبود داده را صفر فرض نکنید.', code }
}
export interface SpendCoverage { available: boolean; applicable: boolean; expectedDays: number; coveredDays: number; missingDays: number; rowCount: number; sourceCampaigns: number }
/** A supplied row proves a supplied day only; no missing day is interpreted as zero spend. */
export function marketingSpendCoverage(spend: AdSpendRow[] | null, filters: MarketingFilters): SpendCoverage {
  const expectedDays = Math.round((Date.parse(filters.to) - Date.parse(filters.from)) / 86400000) + 1
  const applicable = !filters.device && !filters.city && !filters.vendorId && !filters.vendorKind
  const rows = (spend ?? []).filter(row => row.date >= filters.from && row.date <= filters.to && (!filters.source || row.source === filters.source) && (!filters.campaign || row.campaign === filters.campaign))
  const coveredDays = new Set(rows.map(row => row.date)).size
  return { available: spend !== null, applicable, expectedDays, coveredDays, missingDays: Math.max(0, expectedDays - coveredDays), rowCount: rows.length, sourceCampaigns: new Set(rows.map(row => JSON.stringify([row.source, row.campaign]))).size }
}
