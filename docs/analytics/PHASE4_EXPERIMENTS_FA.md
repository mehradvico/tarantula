# شروع فاز ۴ — آزمون A/B

> Updated source scope: docs/analytics/PHASE4_SOURCE_COMPLETION_FA.md covers measurement, in-app, push and webhook integration. Earlier pending-slice notes below are historical, not the current source inventory. No new execution/deployment acceptance.

وضعیت ۲۰۲۶-۱۱-۲۲: کد پنل، API کنترل و SDK اضافه شده؛ بیلد/تست/دیپلوی در این نوبت اجرا نشده است. هیچ آزمون واقعی به‌طور خودکار ساخته یا فعال نشده است. این بخش، تکمیل کل فاز ۴ نیست.

مسیر `/growth/experiments`: مالک گزارش‌ها آزمون را تعریف، پیش‌نویس را ذخیره و صریحاً منتشر می‌کند. حداکثر ۲۰ آزمون با ۲ تا ۴ نسخه و مجموع وزن ۱۰۰، هدف رویدادی، salt و شرط‌های کشور/زبان/نسخهٔ اپ قابل تعریف‌اند. تغییر پیش‌نویس روی اپ اثر ندارد. هر انتشار یا rollback یک دور تازه با شمارهٔ نسخهٔ جدید برای همهٔ آزمون‌ها ایجاد می‌کند؛ تنظیم‌های قبلی در تاریخچهٔ ۲۰ انتشار باقی می‌مانند. خاموش‌کردن نیز به ذخیره و انتشار نیاز دارد.

`GET/POST /api/growth/experiments` نیازمند ادمین مالک است؛ تغییر از همان origin، اندازهٔ محدود و expectedVersion دارد. تعریف‌ها روی volume فعلی و namespace پروژه اتمیک نگهداری می‌شوند؛ محدودیت تک‌پردازه پابرجاست. `GET /client/experiments` فقط snapshot منتشرشده را پس از کنترل کلید عمومی پروژه، origin و نرخ درخواست می‌دهد. مقدارهای عمومی جای اعتبارسنجی یا مجوز سرور نیستند؛ اسرار نباید در آن‌ها گذاشته شوند.

SDK وب باید پس از ساخت تازهٔ خود SDK و یکپارچه‌سازی میزبان استفاده شود:

```ts
// Only after analytics/full consent; the host selects where the UI is displayed.
await tarantula.fetchExperiments()
const assignment = tarantula.getExperiment('checkout', { language: 'fa' })
if (assignment) {
  renderCheckoutVariant(assignment.variant)
  // Call after the assigned UI really became visible.
  tarantula.exposeExperiment(assignment, { language: 'fa' })
}
```

انتخاب نسخه، رویداد نمی‌فرستد. assignment شامل نام آزمون، نسخهٔ نمایش و شمارهٔ دور است؛ اگر snapshot بین نمایش و ثبت تغییر کند، نمایش قدیمی به دور جدید منتسب نمی‌شود. ثبت نمایش در هر نشست/آزمون/دور تکرارزدایی می‌شود. `true` از expose یعنی در صف SDK قرار گرفته است؛ تأیید تحویل سرور نیست. رویداد `experiment_exposure` فقط خصوصیات experiment/revision/variant دارد و شناسهٔ شخصی User/Vendor و نشانی صفحه را حمل نمی‌کند.

بدون رضایت analytics/full دریافت، تخصیص یا نمایش‌سنجی انجام نمی‌شود. کش عمومی حداکثر ۲۴ ساعت، فاصلهٔ دریافت حداقل ۶۰ ثانیه، timeout پنج ثانیه و حجم ۶۴KiB دارد. لغو رضایت، reset و shutdown درخواست و کش را پاک می‌کنند؛ پاسخ دیررس آن‌ها را برنمی‌گرداند. در حالت آفلاین، تعریف کش‌شده ممکن است تا پایان TTL استفاده شود؛ این ابزار برای کنترل امنیتی یا توقف فوری سرویس نیست.

بازبینی منبع کد، انتساب نمایش به دور اشتباه، ارسال شناسهٔ شخصی با رضایت full و رد نام هدف معتبر مثل `checkout:complete` را پیدا کرد؛ اصلاح‌ها در کد اعمال شدند. سناریوهای رگرسیون در `console/tests/growth-experiments.test.mjs` و `sdk/web/test/experiments.test.ts` اضافه شده‌اند، اما اجرا نشده‌اند.

مرحلهٔ بعد فاز ۴: گزارش exposure-to-objective با انتساب و بازهٔ معتبر، فاصلهٔ اطمینان و جلوگیری از اعلام زودهنگام برنده؛ سپس پیام‌های درون‌برنامه‌ای و push با provider واقعی. صفحهٔ فعلی نتیجهٔ آماری ساختگی یا «برنده» اعلام نمی‌کند.
