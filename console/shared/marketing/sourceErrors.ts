export interface MarketingSourceFailure { statusCode: number; statusMessage: string }

/** Return public error codes only; never forward read keys, URLs, source payloads or raw exception messages. */
export function marketingSourceFailure(reason: unknown, phase: 'transport' | 'response', aborted = false): MarketingSourceFailure {
  if (aborted) return { statusCode: 408, statusMessage: 'marketing_request_cancelled' }
  if (phase === 'response') return { statusCode: 502, statusMessage: 'marketing_source_invalid' }
  const error = reason as { statusCode?: number; status?: number; response?: { status?: number }; name?: string; code?: string; cause?: { code?: string; name?: string } } | null
  const status = error?.statusCode ?? error?.status ?? error?.response?.status
  if (status === 404) return { statusCode: 503, statusMessage: 'marketing_api_not_loaded' }
  if (status === 401 || status === 403) return { statusCode: 502, statusMessage: 'marketing_source_auth_failed' }
  if (status === 429) return { statusCode: 429, statusMessage: 'marketing_source_busy' }
  if (status === 408 || status === 504 || [error?.name, error?.cause?.name].includes('TimeoutError') || [error?.code, error?.cause?.code].some(code => code === 'ETIMEDOUT' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'UND_ERR_HEADERS_TIMEOUT')) return { statusCode: 504, statusMessage: 'marketing_source_timeout' }
  if (status === 400 || status === 422) return { statusCode: 502, statusMessage: 'marketing_source_request_rejected' }
  return { statusCode: 502, statusMessage: 'marketing_source_unavailable' }
}

export function marketingRequestError(reason: unknown): string {
  const error = reason as { data?: { statusMessage?: string }; statusMessage?: string; statusCode?: number; status?: number; response?: { status?: number } } | null
  const code = error?.data?.statusMessage ?? error?.statusMessage ?? ''
  const messages: Record<string, string> = {
    marketing_api_not_loaded: 'نسخهٔ در حال اجرای API هنوز گزارش مارکتینگ را ندارد؛ API تارانتولا باید از سورس جدید منتشر شود.',
    marketing_source_auth_failed: 'کلید خواندن کنسول با API همخوان نیست؛ تنظیمات اتصال کنسول و پروژهٔ API باید بررسی شوند.',
    marketing_source_invalid: 'پاسخ API با قرارداد دادهٔ گزارش مارکتینگ همخوان نیست؛ اعتبارسنجی داده و همسان‌بودن نسخهٔ API و کنسول را بررسی کنید.',
    marketing_source_busy: 'ظرفیت دریافت گزارش در API پر است؛ کمی بعد دوباره تلاش کنید.',
    marketing_source_timeout: 'زمان دریافت داده از API پایان یافت؛ وضعیت سرویس و زمان اجرای پرس‌وجو باید بررسی شوند.',
    marketing_source_request_rejected: 'API بازهٔ درخواست گزارش را نپذیرفت؛ نسخه و قرارداد درخواست API و کنسول باید همسان باشند.',
    marketing_source_unavailable: 'کنسول نتوانست داده را از API تارانتولا دریافت کند؛ وضعیت سرویس API و اتصال داخلی آن را بررسی کنید.',
    marketing_request_cancelled: 'دریافت گزارش متوقف شد یا مهلت آن پایان یافت؛ دوباره تلاش کنید.',
    marketing_store_unavailable: 'خواندن داده‌های ذخیره‌شدهٔ مارکتینگ انجام نشد؛ وضعیت فایل داده و لاگ سرور را بررسی کنید.',
    bi_workspace_unavailable: 'فضای کاری گزارش‌ها در سرور قابل خواندن نیست؛ وضعیت فایل داده و لاگ سرور را بررسی کنید.',
  }
  if (Object.hasOwn(messages, code)) return messages[code]!
  const status = error?.statusCode ?? error?.status ?? error?.response?.status
  if (status === 403) return 'دسترسی به داده مارکتینگ فقط برای مالک پروژه مجاز است.'
  if (status === 401) return 'نشست ورود معتبر نیست؛ دوباره وارد شوید.'
  if (status === 400 || status === 422) return 'بازه یا فیلتر معتبر نیست؛ حداکثر ۳۳۶ روز و متن بدون اطلاعات شخصی وارد کنید.'
  if (status === 429) return 'ظرفیت بررسی گزارش پر است؛ کمی بعد دوباره تلاش کنید.'
  return 'دریافت داده انجام نشد؛ اتصال یا وضعیت منابع را بررسی و دوباره تلاش کنید.'
}
