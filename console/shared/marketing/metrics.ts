export interface MarketingMetricDefinition { id:string; name:string; formula:string; owner:string; unit:'count'|'IRT'|'ratio'; version:string; window:string; limitations:string[] }
const definitions:[string,string,string,string,MarketingMetricDefinition['unit'],string[]][]=[
 ['sessions','نشست','COUNT(DISTINCT session.id)','محصول','count',['فقط شناسه نشست صریح؛ با رویداد و کاربر یکی نیست.']],
 ['purchases','خرید قطعی','COUNT(DISTINCT purchase.paymentId)','مالی','count',['فقط پرداخت موفق اعمال‌شده سرور؛ بازپرداخت سابقه تبدیل را حذف نمی‌کند.']],
 ['bookings','رزرو پرداخت‌شده','COUNT(DISTINCT booking.paymentId)','مالی','count',['پرداخت با انجام خدمت متفاوت است.']],
 ['conversions','تبدیل قطعی','purchases + bookings','مالی','count',['شناسه پرداخت در هر نوع تبدیل یکتا است.']],
 ['newCustomers','مشتری جدید','COUNT(DISTINCT userKey WHERE firstPaidAt IN period)','محصول','count',['شناسه مشتری و تاریخ اولین پرداخت قطعی باید کامل باشد.']],
 ['spend','هزینه تبلیغات','SUM(imported cost normalized to IRT)','مارکتینگ','IRT',['ریال تقسیم بر ۱۰؛ بدون فایل هزینه، مقدار ناموجود است.']],
 ['impressions','نمایش','SUM(imported impressions)','مارکتینگ','count',['پوشش فایل هزینه را مالک داده تأیید می‌کند.']],
 ['clicks','کلیک','SUM(imported clicks)','مارکتینگ','count',['کلیک با نشست یکی نیست.']],
 ['netRevenue','درآمد خالص','SUM(server netRevenue)','مالی','IRT',['اگر هر مبلغ یا منبع مالی ناقص باشد کل مبلغ ناموجود است؛ فرمول مالی باید با مالک تأیید شود.']],
 ['contribution','حاشیه مشارکت','SUM(netRevenue - directCost - deliveryCost - paymentCost - vendorShare)','مالی','IRT',['فقط contribution تأییدشده سرور؛ هزینه ناموجود صفر فرض نمی‌شود.']],
 ['refunds','بازپرداخت','SUM(server refund)','مالی','IRT',['بر اساس تاریخ پرداخت تبدیل؛ تاریخ نقدی بازپرداخت در این قرارداد موجود نیست.']],
 ['cac','هزینه جذب مشتری','spend / new identified attributed customers','مارکتینگ','IRT',['تاریخ اولین پرداخت، پوشش ۳۰ روز انتساب و ردیف هزینهٔ صریح برای تک‌تک روزهای همین خلاصه الزامی است؛ مخرج صفر ناموجود. مالک باید پوشش پلتفرم‌ها و حساب‌ها را تأیید کند؛ ردیف روزانه اثبات پوشش همه رسانه‌ها نیست.']],
 ['roas','بازده تبلیغات','attributed netRevenue / spend','مارکتینگ','ratio',['پوشش ناقص انتساب یا نبود ردیف صریح هزینه در هر روز همین خلاصه، نتیجه ناموجود می‌دهد؛ صفر هزینه فقط از ردیف واردشده پذیرفته می‌شود. مالک باید پوشش تمام پلتفرم‌ها، حساب‌ها و کمپین‌های مرتبط را تأیید کند.']],
 ['aov','میانگین ارزش خرید','purchase netRevenue / purchases','مالی','IRT',['رزرو در میانگین خرید کالا وارد نمی‌شود.']],
 ['purchaseConversionRate','نرخ تبدیل خرید','distinct explicit sessions with paid purchase / eligible sessions','محصول','ratio',['تبدیل باید sessionId صریح و نشست قابل مشاهده داشته باشد.']],
 ['bookingConversionRate','نرخ تبدیل رزرو','distinct explicit sessions with paid booking / eligible sessions','محصول','ratio',['رزرو پرداخت‌شده با شروع رزرو متفاوت است.']],
 ['ctr','نرخ کلیک','clicks / impressions','مارکتینگ','ratio',['مخرج صفر یا داده ناقص، ناموجود.']],
 ['cpc','هزینه هر کلیک','spend / clicks','مارکتینگ','IRT',['مخرج صفر یا داده ناقص، ناموجود.']],
 ['repeatRate','نرخ خرید مجدد','mature first-payment cohort customers with >1 paid conversion / mature customers','محصول','ratio',['افق ۳۰/۶۰/۹۰ روز؛ فقط کاربران شناسایی‌شده با firstPaidAt صریح.']],
 ['netLtv','ارزش مشاهده‌شده مشتری','cohort netRevenue through horizon / mature customers','مالی','IRT',['افق محدود ۳۰/۶۰/۹۰ روز، پیش‌بینی طول عمر نیست؛ افق نارس حذف می‌شود.']],
 ['contributionLtv','مشارکت مشاهده‌شده مشتری','cohort contribution through horizon / mature customers','مالی','IRT',['ناقص بودن هر هزینه مقدار را ناموجود می‌کند.']]
]
export const marketingMetrics:MarketingMetricDefinition[]=definitions.map(([id,name,formula,owner,unit,limitations])=>({id,name,formula,owner,unit,version:['cac','roas'].includes(id)?'1.1.0':'1.0.0',window:['repeatRate','netLtv','contributionLtv'].includes(id)?'30/60/90 days from first paid conversion':'Inclusive selected Tehran calendar days; attribution lookback 30 days',limitations}))
export const marketingMetricRegistry=Object.fromEntries(marketingMetrics.map(metric=>[metric.id,metric]))

