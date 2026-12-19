<template>
  <main class="marketing-page"  :dir="localeUi.direction.value" @click.capture="followSectionLink">
    <header class="intro">
      <div><h2>تحلیل و رشد مارکتینگ</h2><p class="muted">عملکرد فروش، رزرو و کمپین‌ها را ببینید و برای قدم بعد تصمیم بگیرید.</p></div>
      <div class="actions"><NuxtLink class="history-link" to="/marketing/campaigns">کمپین‌ها و لینک‌ها</NuxtLink><NuxtLink class="history-link" to="/history">سوابق خرید و رزرو</NuxtLink><button type="button" :disabled="loading" @click="task = 'reports'; loadReport()">{{ loading ? 'در حال دریافت…' : 'تازه‌سازی گزارش' }}</button></div>
    </header>
    <nav class="task-nav" aria-label="بخش‌های مارکتینگ">
      <button v-for="item in tasks" :key="item.id" type="button" :aria-pressed="task === item.id" :aria-controls="`marketing-task-${item.id}`" @click="task = item.id"><strong>{{ item.label }}</strong><span>{{ item.description }}</span></button>
    </nav>

    <div id="marketing-task-reports" v-show="task === 'reports'" class="task-panel">
    <form class="card filters" aria-label="فیلتر مشترک داشبوردها" @submit.prevent="loadReport">
      <div class="section-head filter-heading"><div><h3>بازه و فیلتر گزارش</h3><p class="muted">این انتخاب روی هر پنج گزارش اعمال می‌شود. تاریخ ورودی میلادی است.</p></div><div class="presets" aria-label="بازه‌های سریع"><button v-for="days in [7, 30, 90]" :key="days" type="button" :disabled="loading" @click="selectPeriod(days)">{{ nf.format(days) }} روز اخیر</button></div></div>
      <div class="filter-grid">
        <label>از تاریخ<input v-model="filters.from" type="date" required /></label>
        <label>تا تاریخ<input v-model="filters.to" type="date" required /></label>
        <label>نمایش روند<select v-model="filters.groupBy"><option value="day">روزانه</option><option value="week">هفتگی</option><option value="month">ماهانه (میلادی)</option></select></label>
        <label>مقایسه<select v-model="filters.compare"><option value="none">بدون مقایسه</option><option value="previous_period">دوره قبل</option><option value="previous_year">سال قبل</option></select></label>
        <label>نسبت‌دادن فروش به کمپین<select v-model="filters.attribution"><option value="first_touch">اولین تماس</option><option value="last_non_direct">آخرین تماس غیرمستقیم</option></select></label>
      </div>
      <details class="advanced"><summary>فیلتر بیشتر: کمپین، دستگاه و کسب‌وکار</summary><div class="filter-grid">
        <label>منبع<input v-model="filters.source" maxlength="160" placeholder="همه منابع" /></label>
        <label>کمپین<input v-model="filters.campaign" maxlength="160" placeholder="همه کمپین‌ها" /></label>
        <label>دستگاه تماس منتسب<input v-model="filters.device" maxlength="160" placeholder="همه دستگاه‌ها" /></label>
        <label>شهر کسب‌وکار<input v-model="filters.city" maxlength="160" placeholder="همه شهرها" /></label>
        <label>نوع کسب‌وکار<select v-model="filters.vendorKind"><option value="">همه انواع</option><option v-for="kind in vendorKinds" :key="kind" :value="kind.toLowerCase()">{{ valueName(kind.toLowerCase()) }}</option></select></label>
        <label>کسب‌وکار<SearchableSelect v-model="vendorSelection" :options="vendorOptions" label="کسب‌وکار" placeholder="انتخاب کسب‌وکار با نام" /></label>
      </div></details>
      <div class="actions"><button class="primary" type="submit" :disabled="loading">اعمال فیلترها</button><button type="button" @click="clearFilters">پاک‌کردن فیلترها</button><span class="muted">ساعت تهران · مبالغ به تومان · حداکثر ۳۳۶ روز</span></div>
    </form>

    <section class="report-picker" aria-labelledby="report-picker-title"><div class="section-head"><div><h3 id="report-picker-title">چه چیزی را می‌خواهید بررسی کنید؟</h3><p class="muted">یک گزارش انتخاب کنید؛ بازه و فیلترهای بالا حفظ می‌شوند.</p></div><button type="button" @click="openPivot">مقایسه در جدول محوری</button></div><nav class="boards" aria-label="گزارش‌های مارکتینگ"><button v-for="item in boards" :key="item.id" type="button" :class="{ active: board === item.id }" :aria-pressed="board === item.id" @click="board = item.id"><strong>{{ item.label }}</strong><span>{{ boardDescriptions[item.id] }}</span></button></nav></section>
    <div v-if="loading" class="card loading-state" role="status"><p>در حال دریافت و تطبیق داده‌های گزارش…</p><div class="loading-lines" aria-hidden="true"><span /><span /><span /></div></div>
    <div v-else-if="error" class="card state" role="alert"><div><h3>گزارش دریافت نشد</h3><p class="error">{{ error }}</p><p class="muted">دریافت‌نشدن گزارش به معنی نبود خرید یا رزرو نیست.</p></div><div class="actions"><button class="primary" type="button" @click="loadReport">تلاش دوباره</button><button type="button" @click="task = 'setup'">بررسی اتصال داده</button></div></div>
    <p v-else-if="!report" class="card state" role="status">فیلترها تغییر کرده‌اند؛ برای دریافت داده تازه «اعمال فیلترها» را بزنید.</p>

    <template v-if="report">
      <section class="report-meta" aria-label="مشخصات گزارش"><span>{{ boardLabel }}</span><span>{{ report.filters.from }} تا {{ report.filters.to }}</span><span>تهران · تومان</span><span>دریافت: {{ dateTime(generatedAt) }}</span><span>نسخه داده: {{ nf.format(reportVersion) }}</span></section>
      <p v-if="report.filters.city" class="muted">فیلتر شهر مربوط به شهر عمومی کسب‌وکار است؛ موقعیت کاربر نیست. نشست‌ها بُعد شهر کسب‌وکار ندارند؛ شمارش نشست و قیف این برش نامشخص است.</p>
      <details v-if="report.quality.warnings.length" class="card warnings"><summary>{{ nf.format(report.quality.warnings.length) }} نکته درباره پوشش و اعتبار داده</summary><ul><li v-for="warning in report.quality.warnings" :key="warning">{{ warningText(warning) }}</li></ul></details>

      <section v-if="board === 'overview'" class="kpis" aria-label="شاخص‌های کلیدی">
        <article v-for="metric in headlineMetrics" :key="metric.id" class="card kpi"><span>{{ metricLabels[metric.id] ?? metric.name }}</span><strong :class="{ unknown: metricValue(metric.id) === 'نامشخص' }">{{ metricValue(metric.id) }}</strong><p class="metric-hint">{{ metricHints[metric.id] }}</p><small v-if="report.comparison" :class="{ negative: (report.comparison.changes[metric.id]?.absolute ?? 0) < 0 }">{{ comparisonText(metric.id) }}</small><a href="#marketing-definitions">تعریف و محدودیت شاخص</a></article>
      </section>
      <div v-if="workspaceState && !workspaceState.workspace.spend.length" class="cost-notice"><div><strong>برای محاسبهٔ بازده تبلیغات، هزینه‌ها را وارد کنید</strong><p>هنوز هزینهٔ تبلیغاتی ثبت نشده است؛ نبود هزینهٔ ثبت‌شده به معنی هزینهٔ صفر نیست.</p></div><button type="button" @click="task = 'planning'">ورود هزینه تبلیغات</button></div>


      <section v-if="board === 'overview'" class="card section">
        <div class="section-head"><div><h3>روند درآمد خالص</h3><p class="muted">هر ستون، تجمیع بازه انتخاب‌شده است؛ عدد ناموجود رسم نمی‌شود.</p></div><span v-if="report.comparison" class="muted">مقایسه: {{ report.comparison.from }} تا {{ report.comparison.to }}</span></div>
        <div v-if="report.trend.length" class="trend" aria-label="روند درآمد خالص به تومان"><div v-for="row in report.trend" :key="row.key" class="trend-row"><span>{{ row.label }}</span><div class="track"><span v-if="row.netRevenue !== null" class="bar" :class="{ negative: row.netRevenue < 0 }" :style="{ inlineSize: `${trendWidth(row.netRevenue)}%` }" /></div><strong>{{ money(row.netRevenue) }}</strong></div></div>
        <p v-else class="empty">در این بازه داده‌ای برای روند وجود ندارد.</p>
        <MarketingTable caption="اعداد روند زمانی" :rows="observedRows(report.trend)" :columns="trendColumns" />
        <ul v-if="report.annotations.length" class="annotation-list"><li v-for="row in report.annotations" :key="row.id"><time>{{ row.at }}</time><span>{{ row.title }}</span></li></ul>
      </section>

      <section v-if="board === 'overview'" class="card section"><h3>بودجه و فاصله تا هدف</h3><p class="muted">عملکرد ماه تا پایان تاریخ انتخاب‌شده؛ پوشش ناقص ماه، نامشخص نمایش داده می‌شود.</p><MarketingTable caption="بودجه ماهانه و آهنگ مصرف" :rows="budgetRows" :columns="budgetColumns" /><p v-if="report.budgets.some(item => item.overPace)" class="warning-text">مصرف یک یا چند بودجه جلوتر از آهنگ تقویمی ماه است.</p></section>

      <section v-if="board === 'campaigns'" class="card section"><h3>عملکرد کانال و کمپین</h3><p class="muted">برای فیلتر همه کارت‌ها و مشاهده تبدیل‌های مجاز، روی نام کمپین بزنید.</p><MarketingTable caption="هزینه، جذب و تبدیل کمپین‌ها" :rows="observedRows(report.campaigns)" :columns="campaignColumns" interactive @select="selectCampaign" /></section>

      <section id="marketing-pivot" v-if="board === 'campaigns'" class="card section"><h3>جدول محوری تبدیل‌های قطعی</h3><div class="actions"><label>سطر<select v-model="pivotRow"><option value="campaign">کمپین</option><option value="source">منبع</option><option value="vendorKind">نوع کسب‌وکار</option><option value="city">شهر</option></select></label><label>سطر دوم (اختیاری)<select v-model="pivotSecondary"><option value="">بدون بُعد دوم</option><option value="campaign">کمپین</option><option value="source">منبع</option><option value="vendorKind">نوع کسب‌وکار</option><option value="city">شهر کسب‌وکار</option></select></label><label>ستون<select v-model="pivotColumn"><option value="month">ماه میلادی تهران</option><option value="city">شهر</option><option value="vendorKind">نوع کسب‌وکار</option></select></label><fieldset class="pivot-measures"><legend>شاخص‌های جمع‌پذیر (۱ تا ۳)</legend><label v-for="(label, measure) in pivotMeasureLabels" :key="measure"><input v-model="pivotMeasures" type="checkbox" :value="measure" />{{ label }}</label></fieldset></div><p class="muted">فقط جمع مبلغ ردیف‌های مجاز تبدیل؛ جمع مشتری یکتا و نسبت‌ها ساخته نمی‌شود. خانه بدون ردیف، نامشخص است.</p><p v-if="pivotError" role="status">{{ pivotError }}</p><MarketingTable v-else caption="جدول محوری با جمع هر سطر" :rows="pivotRows" :columns="pivotColumns" /></section>

      <section v-if="board === 'funnel'" class="funnel-grid"><article v-for="kind in (['purchase', 'booking'] as const)" :key="kind" class="card section"><h3>{{ kind === 'purchase' ? 'قیف خرید کالا' : 'قیف رزرو خدمات' }}</h3><p class="muted">مراحل مرتب در یک نشست صریح و حداکثر ۲۴ ساعت؛ پرداخت قطعی مستقل از شروع پرداخت است. در برش شهر یا کسب‌وکار، قیف به دلیل نبود بُعد قابل تطبیق نشست نامشخص می‌ماند.</p><MarketingTable :caption="kind === 'purchase' ? 'مراحل خرید' : 'مراحل رزرو'" :rows="funnelRows(kind)" :columns="funnelColumns" /></article></section>

      <section v-if="board === 'funnel'" class="card section"><div class="section-head"><div><h3>پوشش ردیابی و خطاهای هر مرحله</h3><p class="muted">تعداد مشاهده، افزودن به سبد و شروع پرداخت برای هر صفحه و دستگاه؛ خطای ثبت‌شده با ریزش کاربر یکسان نیست. پوشش فقط در میان نشست‌های مشاهده‌شده سنجیده می‌شود.</p></div><NuxtLink class="history-link" to="/analytics/friction">گزارش خطا و کلیک پیاپی</NuxtLink></div><MarketingTable caption="پوشش رویدادهای مراحل قیف بر اساس صفحه و دستگاه" :rows="trackingRows" :columns="trackingColumns" :empty="unavailable('events') ? 'منبع رویدادها در دسترس نیست؛ پوشش ردیابی قابل محاسبه نیست.' : 'در این بازه و برش، رویداد ردیابی‌شده‌ای برای نمایش وجود ندارد.'" /><div class="actions"><NuxtLink class="history-link" to="/analytics/sessions">مرور و فیلتر نشست‌ها</NuxtLink><NuxtLink class="history-link" to="/analytics/behavior-segment">گروه مشاهده محصول بدون افزودن به سبد</NuxtLink></div></section>
      <section v-if="board === 'economics'" class="card section"><h3>درآمد و حاشیه مشارکت کسب‌وکارها</h3><p class="muted">درآمد، بازپرداخت و حاشیه مشارکت پرداخت‌های ثبت‌شده؛ ظرفیت یا موجودی در قرارداد این گزارش موجود نیست.</p><MarketingTable caption="اقتصاد کالا و خدمت" :rows="observedRows(report.economics)" :columns="economicsColumns" /><button type="button" @click="showDetails = !showDetails">{{ showDetails ? 'بستن جزئیات پرداخت‌ها' : 'مشاهده ردیف‌های مجاز پرداخت' }}</button></section>

      <template v-if="board === 'retention-quality'">
        <section v-if="report.experiments" class="card section"><h3>نتایج مالی توصیفی آزمون‌های A/B</h3><p class="muted">پرداخت‌های دارای مواجهه معتبر به نسخه منتشرشده مرتبط می‌شوند. این جدول برنده، اثر علّی یا معناداری آماری تعیین نمی‌کند؛ نتیجه آزمون‌های مستقل را با هم جمع نکنید.</p><MarketingTable caption="پرداخت و بازپرداخت به تفکیک آزمون، بازبینی و نسخه" :rows="experimentRows" :columns="experimentColumns" /><p class="muted">تبدیل منطبق: {{ count(experimentCoverage.matchedConversions) }} · بدون مواجهه منطبق: {{ count(experimentCoverage.unmatchedConversions) }} · ارتباط مبهم: {{ count(experimentCoverage.ambiguousConversions) }} · مواجهه نامعتبر: {{ count(experimentCoverage.invalidExposures) }}</p><p v-if="report.experiments.warnings.length" class="warning-text">پوشش مواجهه یا پیوند پرداخت این آزمون‌ها محدود است؛ ردیف بدون مواجهه معتبر به نسخه‌ای منتسب نمی‌شود.</p></section>
        <section class="card section"><h3>بازگشت مشتری و ارزش مشاهده‌شده</h3><p class="muted">مبنای اولین پرداخت تأییدشده از اولین پرداخت مشاهده‌شده جداست. افق نارس یا تاریخچه ناقص «نامشخص» می‌ماند؛ ارزش مشتری، مشاهده‌شده است و پیش‌بینی طول عمر نیست.</p><MarketingTable caption="گروه‌های ورود با افق ۳۰، ۶۰ و ۹۰ روز" :rows="cohortRows" :columns="cohortColumns" /></section>
        <section class="card section"><h3>سلامت و تطبیق داده</h3><div class="quality-stats"><p>نشست با منبع مشخص <strong>{{ percent(report.quality.knownSourceRate) }}</strong></p><p>تبدیل قابل انتساب <strong>{{ percent(report.quality.attributionRate) }}</strong></p><p>تبدیل بدون منبع <strong>{{ count(unavailable('purchases') || unavailable('bookings') ? null : report.quality.unattributedConversions) }}</strong></p><p>خرید بدون رویداد منطبق پرداخت و نشست <strong>{{ count(unavailable('purchases') || unavailable('events') ? null : report.quality.missingPurchaseEvents) }}</strong></p><p>رزرو بدون رویداد منطبق پرداخت و نشست <strong>{{ count(unavailable('bookings') || unavailable('events') ? null : report.quality.missingBookingEvents) }}</strong></p></div><p class="muted">تطبیق، شناسه پرداخت، نوع تبدیل و همان نشست ثبت‌شده در checkout را بررسی می‌کند. رویداد قدیمیِ بدون شناسه پرداخت یا بازگشت در نشست دیگر، نامنطبق می‌ماند؛ شمارش مالی از سرور است.</p><MarketingTable caption="اختلاف‌های ثبت‌شده" :rows="issueRows" :columns="issueColumns" /></section>
      </template>

      <details class="card section source-details"><summary>جزئیات منابع و زمان آخرین داده</summary><h3 class="sr-only">وضعیت منابع و آخرین داده</h3><p class="muted">زمان زیر مربوط به آخرین ردیف دریافت‌شده در بازه گزارش است؛ زمان اجرای همگام‌سازی اتصال نیست.</p><ul class="sources"><li v-for="source in report.quality.sources" :key="source.id"><strong>{{ sourceLabel(source.id) }}</strong><span :class="source.available ? 'available' : 'error'">{{ source.available ? 'در دسترس' : 'داده در دسترس نیست' }}</span><time>آخرین داده: {{ dateTime(source.lastUpdatedAt) }}</time><span v-if="source.error" class="error">{{ marketingSourceDiagnostic(source).title }} <code v-if="marketingSourceDiagnostic(source).code" dir="ltr">{{ marketingSourceDiagnostic(source).code }}</code></span><span v-if="source.error" class="muted">{{ marketingSourceDiagnostic(source).action }}</span></li></ul><p v-if="!report.quality.sources.length" class="empty">اطلاعات منبع موجود نیست.</p></details>

      <section v-if="showDetails" class="card section"><div class="section-head"><h3>تبدیل‌های مجاز زیر گزارش</h3><button type="button" @click="showDetails = false">بستن جزئیات</button></div><p class="muted">همان بازه و فیلتر گزارش؛ ستون‌های هویت User در این نما نمایش داده نمی‌شوند. اولین پرداخت مشاهده‌شده، کامل‌بودن تاریخچه را ثابت نمی‌کند؛ شناسه نشست مستعار است و تطبیق را با شناسه پرداخت سرور بررسی کنید.</p><MarketingTable caption="پرداخت‌ها و وضعیت انجام" :rows="detailRows" :columns="detailColumns" /></section>

      <section class="card section exports" aria-label="دریافت خروجی"><div class="section-head"><div><h3>خروجی همین داشبورد</h3><p class="muted">فیلتر، واحد، زمان و مجوز گزارش در خروجی حفظ می‌شود. CSV چندجدولی به‌صورت ZIP است.</p></div><button type="button" @click="showDetails = !showDetails">{{ showDetails ? 'بستن ردیف‌های زیر گزارش' : 'مشاهده ردیف‌های زیر گزارش' }}</button></div><div class="actions"><button v-for="format in exportFormats" :key="format" type="button" :disabled="!!exporting" @click="exportReport(format)">{{ exporting === format ? 'در حال آماده‌سازی…' : format === 'print' ? 'چاپ' : format.toUpperCase() }}</button><button type="button" :disabled="!!exporting" @click="exportPng">PNG خلاصه</button></div><p v-if="exportError" class="error" role="alert">{{ exportError }}</p></section>
    </template>

    </div>
    <div id="marketing-task-planning" v-show="task === 'planning'" class="task-panel">
      <div class="task-heading"><h3>هزینه و برنامه‌ریزی کمپین‌ها</h3><p class="muted">هزینه واقعی را وارد کنید؛ سپس بودجه، هدف فروش و رویدادهای مهم را ثبت کنید.</p></div>
    <MarketingWorkspace v-if="workspaceState && !forbidden" :workspace="workspaceState.workspace" :version="workspaceState.version" :busy="saving" :message="workspaceMessage" :failed="workspaceFailed" @mutate="mutateWorkspace" />
    <div v-else-if="workspaceMessage && !forbidden" class="card state" role="alert">{{ workspaceMessage }}<button type="button" @click="loadWorkspace">دریافت دوباره فضای کاری</button></div>

    </div>
    <div id="marketing-task-saved" v-show="task === 'saved'" class="task-panel">
      <div class="task-heading"><h3>ذخیره، ارسال و هشدار</h3><p class="muted">فیلترهای گزارش را ذخیره کنید و زمان‌بندی ارسال یا قوانین هشدار را جداگانه تنظیم کنید.</p><button type="button" @click="task = 'reports'">برگشت به گزارش و انتخاب فیلتر</button></div>
      <MarketingSetup v-if="!forbidden" :filters="report?.filters ?? filters" @configured="savedPanel?.reload()" />
      <MarketingSaved ref="savedPanel" v-if="!forbidden" :filters="report?.filters ?? filters" :board="board" :initial-id="typeof route.query.saved === 'string' ? route.query.saved : undefined" @open="openSavedReport" @changed="onSavedChanged" />
      <MarketingAlerts v-if="!forbidden" :saved-reports="savedReports" />
    </div>
    <div id="marketing-task-setup" v-show="task === 'setup'" class="task-panel">
      <MarketingReadiness v-if="!forbidden" :report="report" :filters="filters" :spend="workspaceState?.workspace.spend ?? null" :saved-reports="savedReports" :saved-known="savedKnown" :initializing="savedPanel?.saving ?? false" @initialize="savedPanel?.saveDefaults()" />
    </div>
    <details id="marketing-definitions" class="card definitions"><summary>فرهنگ شاخص‌ها و قواعد انتساب</summary><p class="muted">انتساب: پنجره ۳۰ روزه پیش از پرداخت، با مدل انتخاب‌شده در فیلتر. Direct جای تماس شناخته‌شده غیرمستقیم را نمی‌گیرد. روزهای گزارش بر اساس تهران هستند. اعداد ناموجود هرگز صفر فرض نمی‌شوند.</p><article v-for="metric in marketingMetrics" :key="metric.id"><h3>{{ metric.name }} <small>نسخه {{ metric.version }} · مالک: {{ metric.owner }} · {{ metric.unit === 'IRT' ? 'تومان' : metric.unit === 'ratio' ? 'نسبت' : 'تعداد' }}</small></h3><code dir="ltr">{{ metric.formula }}</code><p>{{ ['repeatRate', 'netLtv', 'contributionLtv'].includes(metric.id) ? 'افق ۳۰، ۶۰ و ۹۰ روز از اولین پرداخت قطعی' : 'روزهای تقویمی بازه انتخاب‌شده در تهران؛ سابقه انتساب ۳۰ روز' }}</p><ul><li v-for="note in metric.limitations" :key="note">{{ note }}</li></ul></article></details>
  </main>
</template>

<script setup lang="ts">
import MarketingTable, { type MarketingColumn } from '~/components/marketing/MarketingTable.vue'
import MarketingWorkspace from '~/components/marketing/MarketingWorkspace.vue'
import MarketingSaved from '~/components/marketing/MarketingSaved.vue'
import MarketingSetup from '~/components/marketing/MarketingSetup.vue'
import MarketingReadiness from '~/components/marketing/MarketingReadiness.vue'
import { marketingSourceDiagnostic } from '~~/shared/marketing/readiness'
import MarketingAlerts from '~/components/marketing/MarketingAlerts.vue'
import type { SavedMarketingBoard, SavedMarketingSpec } from '~~/shared/marketing/saved'
import type { MarketingFilters, MarketingReport, MarketingWorkspace as Workspace, MarketingGroup, MarketingSummary } from '~~/shared/marketing/contracts'
import { parseMarketingFilters } from '~~/shared/marketing/validation'
import { marketingRequestError } from '~~/shared/marketing/sourceErrors'
import { marketingMetrics } from '~~/shared/marketing/metrics'
import { systemValueName } from '~~/shared/presentation/values'
import { parseBusinessNameReference, type BusinessNameReference } from '~~/shared/business/names'
import { useBusiness, type VendorsReport } from '~/composables/useBusiness'
import { buildMarketingPivot } from '~~/shared/marketing/analytics'
definePageMeta({ title: 'تحلیل و رشد مارکتینگ' })
const localeUi = useLocale(), { eventName } = useEventDisplay()
const valueName = (value: string | null | undefined) => systemValueName(value ?? 'unknown', localeUi.language.value)
type Board = 'overview' | 'campaigns' | 'funnel' | 'economics' | 'retention-quality'
type Task = 'reports' | 'planning' | 'saved' | 'setup'
const task = ref<Task>('reports')
const tasks: { id: Task; label: string; description: string }[] = [{ id: 'reports', label: 'گزارش عملکرد', description: 'فروش، رزرو و نتیجه کمپین‌ها' }, { id: 'planning', label: 'هزینه و بودجه', description: 'ورود هزینه و تعیین هدف' }, { id: 'saved', label: 'ذخیره و ارسال', description: 'گزارش‌های آماده و اعلان‌ها' }, { id: 'setup', label: 'وضعیت اتصال', description: 'منابع داده و تنظیمات دسترسی' }]
const boardDescriptions: Record<Board, string> = { overview: 'فروش و هزینه در یک نگاه', campaigns: 'کدام کانال نتیجه می‌دهد؟', funnel: 'کاربر کجا از خرید منصرف می‌شود؟', economics: 'درآمد و حاشیه مشارکت هر کسب‌وکار', 'retention-quality': 'خرید مجدد و اعتبار داده‌ها' }
const metricLabels: Record<string, string> = { spend: 'هزینه تبلیغات', newCustomers: 'مشتریان جدید', purchases: 'خرید قطعی', bookings: 'رزرو پرداخت‌شده', netRevenue: 'درآمد خالص', contribution: 'حاشیه مشارکت', cac: 'هزینه جذب مشتری (CAC)', roas: 'بازده هزینه تبلیغات (ROAS)' }
const metricHints: Record<string, string> = { spend: 'بر اساس هزینه‌های ثبت‌شده و پوشش بازه', newCustomers: 'وابسته به پوشش معتبر سابقه خرید مشتری', purchases: 'خریدهای دارای پرداخت قطعی سرور', bookings: 'رزروهای دارای پرداخت قطعی سرور', netRevenue: 'مبلغ خالص مطابق قرارداد مالی گزارش', contribution: 'درآمد پس از هزینه‌های قابل محاسبه', cac: 'هزینه تبلیغات به ازای مشتری جدید', roas: 'نسبت درآمد منتسب به هزینه تبلیغات' }

type ExportFormat = 'csv' | 'json' | 'xlsx' | 'pdf' | 'print'
interface WorkspaceState { version: number; updatedAt: string; workspace: Workspace }
const nf = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })
const route = useRoute()
const savedReports = ref<{ id: string; name: string; version: number; board?: SavedMarketingBoard }[]>([])
const savedPanel = ref<InstanceType<typeof MarketingSaved> | null>(null), savedKnown = ref(false)
function onSavedChanged(rows: { id: string; name: string; version: number; board?: SavedMarketingBoard }[]) { savedReports.value = rows; savedKnown.value = true }
async function openPivot() { task.value = 'reports'; board.value = 'campaigns'; await nextTick(); document.getElementById('marketing-pivot')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }
const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' })
const tehranDay = (date: Date) => dayFormatter.format(date)
const defaultFilters = (): MarketingFilters => ({ from: tehranDay(new Date(Date.now() - 29 * 86400000)), to: tehranDay(new Date()), groupBy: 'day', compare: 'none', attribution: 'last_non_direct', source: '', campaign: '', device: '', city: '', vendorKind: '', vendorId: '' })
const filters = reactive<MarketingFilters>(defaultFilters())
const board = ref<Board>('overview')
const boards: { id: Board; label: string }[] = [{ id: 'overview', label: 'نمای کلی' }, { id: 'campaigns', label: 'کانال و کمپین' }, { id: 'funnel', label: 'قیف خرید و رزرو' }, { id: 'economics', label: 'درآمد کسب‌وکارها' }, { id: 'retention-quality', label: 'بازگشت و کیفیت داده' }]
const boardLabel = computed(() => boards.find(item => item.id === board.value)?.label ?? '')
const vendorKinds = ['Store', 'Clinic', 'Groomer', 'Coach', 'School', 'Pansion']
const report = ref<MarketingReport | null>(null), loading = ref(false), error = ref(''), forbidden = ref(false)
const generatedAt = ref(''), reportVersion = ref(0), showDetails = ref(false)
const workspaceState = ref<WorkspaceState | null>(null), saving = ref(false), workspaceMessage = ref(''), workspaceFailed = ref(false)
const exporting = ref(''), exportError = ref('')
let reportRequest = 0, workspaceRequest = 0, exportRequest = 0
let reportController: AbortController | null = null, workspaceController: AbortController | null = null, exportController: AbortController | null = null, mutationController: AbortController | null = null
let disposed = false
const count = (value: number | null | undefined) => value == null || !Number.isFinite(value) ? 'نامشخص' : nf.format(value)
const money = (value: number | null | undefined) => value == null ? 'نامشخص' : `${count(value)} تومان`
const percent = (value: number | null | undefined) => value == null ? 'نامشخص' : `${count(value * 100)}٪`
function dateTime(value: string | null) { if (!value || !Number.isFinite(Date.parse(value))) return 'زمان نامشخص'; return new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) }
function statusOf(cause: unknown) { const e = cause as { status?: number; statusCode?: number; response?: { status?: number } }; return e?.statusCode ?? e?.status ?? e?.response?.status }
function requestError(cause: unknown) { return marketingRequestError(cause) }
watch(filters, () => { reportController?.abort(); cancelExport(); reportRequest++; report.value = null; loading.value = false; error.value = ''; showDetails.value = false }, { deep: true, flush: 'sync' })
watch(board, cancelExport)
function cancelExport() { exportController?.abort(); exportRequest++; exporting.value = ''; exportError.value = '' }
async function loadReport() {
  cancelExport()
  const id = ++reportRequest
  reportController?.abort(); reportController = new AbortController(); report.value = null; loading.value = true; error.value = ''; showDetails.value = false
  try {
    let selected: MarketingFilters
    try { selected = parseMarketingFilters({ ...filters }) } catch { throw { statusCode: 400 } }
    if ((Date.parse(selected.to) - Date.parse(selected.from)) / 86400000 >= 336) throw new Error('range')
    const result = await $fetch<{ report: MarketingReport; version: number; generatedAt: string }>('/api/marketing/report', { method: 'POST', body: { filters: selected }, signal: reportController.signal })
    if (disposed || id !== reportRequest) return
    report.value = result.report; generatedAt.value = result.generatedAt; reportVersion.value = result.version; forbidden.value = false
  } catch (cause) { if (!disposed && id === reportRequest) { error.value = cause instanceof Error && cause.message === 'range' ? 'بازه گزارش حداکثر ۳۳۶ روز است.' : requestError(cause); forbidden.value = statusOf(cause) === 403 } }
  finally { if (!disposed && id === reportRequest) loading.value = false }
}
function selectPeriod(days: number) { filters.from = tehranDay(new Date(Date.now() - (days - 1) * 86400000)); filters.to = tehranDay(new Date()); void loadReport() }
function clearFilters() { Object.assign(filters, defaultFilters()); loadReport() }
function openSavedReport(spec: SavedMarketingSpec) { task.value = 'reports'; Object.assign(filters, defaultFilters(), spec.filters); board.value = spec.board; void loadReport() }
async function selectCampaign(row: Record<string, unknown>) { filters.source = typeof row.source === 'string' ? row.source : ''; filters.campaign = typeof row.campaign === 'string' ? row.campaign : ''; await loadReport(); showDetails.value = !!report.value }
async function loadWorkspace() {
  const id = ++workspaceRequest; workspaceController?.abort(); workspaceController = new AbortController()
  try { const state = await $fetch<WorkspaceState>('/api/marketing/workspace', { signal: workspaceController.signal }); if (!disposed && id === workspaceRequest) { workspaceState.value = state; workspaceMessage.value = '' } }
  catch (cause) { if (!disposed && id === workspaceRequest) { workspaceMessage.value = requestError(cause); workspaceFailed.value = true; if (statusOf(cause) === 403) forbidden.value = true } }
}
async function mutateWorkspace(body: Record<string, unknown>) {
  if (!workspaceState.value || saving.value) return
  saving.value = true; workspaceMessage.value = ''; workspaceFailed.value = false; mutationController = new AbortController()
  try {
    const state = await $fetch<WorkspaceState>('/api/marketing/workspace', { method: 'PATCH', body: { ...body, expectedVersion: workspaceState.value.version }, signal: mutationController.signal })
    if (disposed) return
    workspaceState.value = state; workspaceMessage.value = 'تغییرات ذخیره شد.'; await loadReport()
  } catch (cause) {
    if (disposed) return
    if (statusOf(cause) === 409) { await loadWorkspace(); workspaceMessage.value = 'داده هم‌زمان تغییر کرده است. نسخه تازه دریافت شد؛ فرم شما حفظ شده است. تغییرات را بررسی و دوباره ذخیره کنید.'; report.value = null }
    else workspaceMessage.value = statusOf(cause) === 400 ? 'ثبت انجام نشد؛ مقدارها، کلید تکراری و سقف ردیف‌ها را بررسی کنید.' : requestError(cause)
    workspaceFailed.value = true
  } finally { if (!disposed) saving.value = false }
}
function unavailable(id: string) {
  if (id === 'sessions' && report.value?.filters.city) return true
  const aliases: Record<string, string[]> = { sessions: ['sessions', 'marketing_sessions'], events: ['events', 'marketing_events'], purchases: ['purchases', 'orders', 'marketing_orders', 'conversions', 'commerce'], bookings: ['bookings', 'marketing_bookings', 'conversions', 'commerce'] }
  return !report.value?.quality.sources.some(source => source.available && (aliases[id] ?? [id]).includes(source.id))
}
function observedRows(rows: MarketingGroup[]) { return rows.map(row => ({ ...row, label: groupDisplayName(row), sessions: unavailable('sessions') ? null : row.sessions, purchases: unavailable('purchases') ? null : row.purchases, bookings: unavailable('bookings') ? null : row.bookings, conversions: unavailable('purchases') || unavailable('bookings') ? null : row.conversions })) }
const headlineMetrics = computed(() => marketingMetrics.filter(metric => ['spend', 'newCustomers', 'purchases', 'bookings', 'netRevenue', 'contribution', 'cac', 'roas'].includes(metric.id)))
function metricValue(id: string) { if (!report.value) return 'نامشخص'; if (id === 'purchases' && unavailable('purchases') || id === 'bookings' && unavailable('bookings')) return 'نامشخص'; const metric = marketingMetrics.find(item => item.id === id); const value = report.value.overview[id as keyof MarketingSummary]; return metric?.unit === 'IRT' ? money(value) : metric?.unit === 'ratio' ? value == null ? 'نامشخص' : `${count(value)}×` : count(value) }
function comparisonText(id: string) { const change = report.value?.comparison?.changes[id]; if (!change || change.absolute === null || id === 'purchases' && unavailable('purchases') || id === 'bookings' && unavailable('bookings')) return 'مقایسه نامشخص'; return `${change.absolute > 0 ? '+' : ''}${count(change.absolute)} · ${percent(change.percent)} نسبت به دوره مقایسه` }
function trendWidth(value: number) { const max = Math.max(...(report.value?.trend.map(row => Math.abs(row.netRevenue ?? 0)) ?? []), 1); return Math.abs(value) / max * 100 }
const col = (key: string, label: string, kind: MarketingColumn['kind'] = 'number'): MarketingColumn => ({ key, label, kind })
const trendColumns = [col('label', 'بازه', 'text'), col('sessions', 'نشست'), col('purchases', 'خرید قطعی'), col('bookings', 'رزرو پرداخت‌شده'), col('spend', 'هزینه', 'money'), col('netRevenue', 'درآمد خالص', 'money'), col('contribution', 'حاشیه مشارکت', 'money')]
const campaignColumns = [col('label', 'منبع / کمپین', 'text'), col('impressions', 'نمایش'), col('clicks', 'کلیک'), col('sessions', 'نشست'), col('ctr', 'نرخ کلیک (CTR)', 'percent'), col('cpc', 'هزینه هر کلیک', 'money'), col('conversions', 'تبدیل قطعی'), col('spend', 'هزینه', 'money'), col('netRevenue', 'درآمد خالص', 'money'), col('contribution', 'مشارکت', 'money'), col('cac', 'هزینه جذب مشتری', 'money'), col('roas', 'بازده تبلیغات', 'ratio')]
const economicsColumns = [col('label', 'Vendor / محصول / خدمت', 'text'), col('purchases', 'خرید'), col('bookings', 'رزرو'), col('netRevenue', 'درآمد خالص', 'money'), col('refunds', 'بازپرداخت', 'money'), col('contribution', 'حاشیه مشارکت', 'money'), col('aov', 'میانگین مبلغ سفارش', 'money')]
const budgetColumns = [col('month', 'ماه', 'text'), col('source', 'منبع', 'text'), col('campaign', 'کمپین', 'text'), col('budget', 'بودجه', 'money'), col('actualSpend', 'هزینه واقعی', 'money'), col('spendRate', 'مصرف بودجه', 'percent'), col('expectedSpendRate', 'آهنگ تقویمی', 'percent'), col('sales', 'فروش'), col('salesTarget', 'هدف فروش'), col('salesRate', 'تحقق فروش', 'percent'), col('bookings', 'رزرو'), col('bookingTarget', 'هدف رزرو'), col('bookingRate', 'تحقق رزرو', 'percent'), col('paceLabel', 'وضعیت', 'text')]
const budgetRows = computed(() => report.value?.budgets.map(row => ({ ...row, sales: unavailable('purchases') ? null : row.sales, salesRate: unavailable('purchases') ? null : row.salesRate, bookings: unavailable('bookings') ? null : row.bookings, bookingRate: unavailable('bookings') ? null : row.bookingRate, paceLabel: row.spendRate === null ? 'پوشش نامشخص' : row.overPace ? 'جلوتر از آهنگ ماه' : 'در محدوده آهنگ ماه' })) ?? [])
const funnelColumns = [col('label', 'مرحله', 'text'), col('count', 'تعداد'), col('failureCount', 'رویداد ناموفق ثبت‌شده'), col('rate', 'نرخ عبور', 'percent'), col('dropOff', 'ریزش', 'percent')]
function funnelRows(kind: 'purchase' | 'booking') {
  const unsupportedScope = !!(report.value?.filters.vendorId || report.value?.filters.vendorKind || report.value?.filters.city)
  return report.value?.funnels[kind].map(row => ({ ...row, label: eventName(row.name), failureCount: unsupportedScope || unavailable('events') ? null : row.failureCount, count: unsupportedScope || unavailable('events') || unavailable('sessions') || unavailable(kind === 'purchase' ? 'purchases' : 'bookings') ? null : row.count, rate: unsupportedScope ? null : row.rate, dropOff: unsupportedScope ? null : row.dropOff })) ?? []
}
const cohortRows = computed(() => report.value?.cohorts.map(row => ({ ...row, basisLabel: row.basis === 'certified_first_payment' ? 'اولین پرداخت با تاریخچه تأییدشده' : 'اولین پرداخت مشاهده‌شده' })) ?? [])
const cohortColumns = [col('basisLabel', 'مبنای گروه', 'text'), col('month', 'ماه اولین پرداخت', 'text'), col('horizon', 'افق (روز)'), col('customers', 'مشتری گروه'), col('eligibleCustomers', 'مشتری با افق کامل'), col('repeatCustomers', 'خرید مجدد'), col('repeatRate', 'نرخ خرید مجدد', 'percent'), col('netLtv', 'ارزش مشاهده‌شده', 'money'), col('contributionLtv', 'مشارکت مشتری', 'money')]
const experimentRows = computed(() => report.value?.experiments?.rows.map(row => ({ ...row, paidConversions: unavailable('events') || unavailable('purchases') || unavailable('bookings') ? null : row.paidConversions, purchases: unavailable('events') || unavailable('purchases') ? null : row.purchases, bookings: unavailable('events') || unavailable('bookings') ? null : row.bookings })) ?? [])
const experimentCoverage = computed(() => { const coverage = report.value?.experiments?.coverage, paidComplete = !unavailable('events') && !unavailable('purchases') && !unavailable('bookings'); return { matchedConversions: paidComplete ? coverage?.matchedConversions : null, unmatchedConversions: paidComplete ? coverage?.unmatchedConversions : null, ambiguousConversions: paidComplete ? coverage?.ambiguousConversions : null, invalidExposures: !unavailable('events') ? coverage?.invalidExposures : null } })
const experimentColumns = [col('name', 'آزمون', 'text'), col('experiment', 'کلید آزمون', 'text'), col('revision', 'بازبینی'), col('variant', 'نسخه', 'text'), col('paidConversions', 'تبدیل قطعی'), col('purchases', 'خرید'), col('bookings', 'رزرو'), col('netRevenue', 'درآمد خالص', 'money'), col('refunds', 'بازپرداخت', 'money')]
const issueRows = computed(() => report.value?.quality.issues.map(row => ({ ...row, statusLabel: { open: 'باز', investigating: 'در حال بررسی', resolved: 'برطرف شده' }[row.status], at: dateTime(row.updatedAt) })) ?? [])
const issueColumns = [col('reason', 'موضوع اختلاف', 'text'), col('statusLabel', 'وضعیت', 'text'), col('note', 'نتیجه بررسی', 'text'), col('at', 'آخرین تغییر', 'text')]
const attributionReasonLabel = (reason: string | null | undefined) => ({ no_identity_link: 'پرداخت به نشست یا هویت مجاز وصل نیست', no_touch_in_window: 'تماس واجد شرایط در پنجره انتساب پیدا نشد', unknown_source: 'منبع تماس مشخص نیست', sessions_unavailable: 'منبع نشست‌ها در دسترس نیست' } as Record<string,string>)[reason ?? ''] ?? (reason ? 'نیازمند بررسی' : 'منتسب به منبع')
const campaignReasonLabel = (reason: string | null | undefined) => ({ direct: 'ورود مستقیم', campaign_missing: 'نام کمپین ثبت نشده', source_unknown: 'منبع مشخص نیست' } as Record<string,string>)[reason ?? ''] ?? (reason ? 'نیازمند بررسی' : 'کمپین مشخص است')
const trackingRows = computed(() => {
  const f = report.value?.filters, unsupported = !!(f?.vendorId || f?.vendorKind || f?.city) || unavailable('events')
  return report.value?.quality.trackingCoverage?.map(row => ({ ...row,
    device: ({ mobile: 'موبایل', desktop: 'رایانه', tablet: 'تبلت', unknown: 'نامشخص' } as Record<string,string>)[row.device] ?? row.device,
    ...Object.fromEntries(['pageViews','sessions','itemViews','cartAdds','checkouts','bookingStarts','bookingPayments','failures','coveredSessions','coverageRate'].map(key => [key, unsupported ? null : row[key as keyof typeof row]]))
  })) ?? []
})
const trackingColumns = [col('page', 'صفحه', 'text'), col('device', 'دستگاه', 'text'), col('sessions', 'نشست مشاهده‌شده'), col('pageViews', 'بازدید صفحه'), col('itemViews', 'مشاهده محصول'), col('cartAdds', 'افزودن به سبد'), col('checkouts', 'شروع پرداخت'), col('bookingStarts', 'شروع رزرو'), col('bookingPayments', 'شروع پرداخت رزرو'), col('failures', 'رویداد ناموفق'), col('coveredSessions', 'نشست با مرحله ردیابی‌شده'), col('coverageRate', 'پوشش ردیابی', 'percent')]
function entityRef(type: BusinessNameReference['type'], id: unknown, kind?: unknown, vendorId?: unknown): BusinessNameReference | null {
  if (id == null || id === '') return null
  try { return parseBusinessNameReference({ type, id: String(id), ...(kind && ['vendor','service','package','booking'].includes(type) ? {kind: String(kind).toLowerCase()} : {}), ...(vendorId != null && ['service','package'].includes(type) ? {vendorId: String(vendorId)} : {}) }) } catch { return null }
}
function conversionRefs(row: MarketingReport['details']['conversions'][number]): BusinessNameReference[] {
  return [entityRef('vendor',row.vendorId,row.vendorKind),entityRef('product',row.productId),entityRef('service',row.serviceId,row.vendorKind,row.vendorId)].filter((ref): ref is BusinessNameReference => ref !== null)
}
function economyRefs(row: MarketingGroup): BusinessNameReference[] {
  if ('source' in row || !row.key.startsWith('[')) return []
  try { const [kind,vendorId,productId,serviceId] = JSON.parse(row.key); return [entityRef('vendor',vendorId,kind),entityRef('product',productId),entityRef('service',serviceId,kind,vendorId)].filter((ref): ref is BusinessNameReference => ref !== null) } catch { return [] }
}
const requestedNames = computed(() => (report.value?.details.conversions.flatMap(conversionRefs) ?? []).concat(report.value?.economics.flatMap(economyRefs) ?? []).concat(entityRef('vendor',filters.vendorId,filters.vendorKind) ? [entityRef('vendor',filters.vendorId,filters.vendorKind)!] : []))
const businessNames = useBusinessNames(requestedNames)
function entityCell(ref: BusinessNameReference | null, id: unknown) { return {displayName: ref ? businessNames.name(ref) : id == null ? '—' : localeUi.language.value === 'en' ? 'Name unavailable' : 'نام در دسترس نیست', code: id == null ? '' : String(id)} }
function groupDisplayName(row: MarketingGroup) {
  const refs = economyRefs(row)
  if (refs.length) return {displayName: refs.map(ref=>businessNames.name(ref)).join(' · '),code: refs.map(ref=>ref.id).join(' / ')}
  if ('source' in row) return [valueName(row.source),row.campaign && row.campaign !== 'unknown' ? row.campaign : valueName('unknown')].join(' · ')
  return row.label
}
const { data: vendorDirectory } = useBusiness<VendorsReport>('vendors')
const vendorSelection = computed({get:()=>filters.vendorId ? `${filters.vendorKind}:${filters.vendorId}` : '',set:(value:string)=>{if(!value){filters.vendorId='';return}const [kind,id]=value.split(':');filters.vendorKind=kind!;filters.vendorId=id!}})
const vendorOptions = computed(() => {
 const rows=[{value:'',label:localeUi.language.value==='en'?'All businesses':'همه کسب‌وکارها',detail:'',raw:true},...(vendorDirectory.value?.vendors??[]).filter(row=>!filters.vendorKind||row.facts.kind===filters.vendorKind).map(row=>({value:`${row.facts.kind}:${row.facts.id}`,label:row.facts.name||valueName('unknown'),detail:`${valueName(row.facts.kind)} · #${row.facts.id}`,raw:true}))]
 if(vendorSelection.value&&!rows.some(row=>row.value===vendorSelection.value)){const ref=entityRef('vendor',filters.vendorId,filters.vendorKind);rows.push({value:vendorSelection.value,label:ref?businessNames.name(ref):localeUi.language.value==='en'?'Selected business; type unavailable':'کسب‌وکار انتخاب‌شده؛ نوع نامشخص',detail:`#${filters.vendorId}`,raw:true})}
 return rows
})
const detailRows = computed(() => report.value?.details.conversions.map(row => ({ id: row.id, paymentId: row.paymentId, orderId: row.orderId ?? null, bookingId: row.bookingId ?? null, sessionId: row.sessionId, firstPaidAt: row.firstPaidAt ? dateTime(row.firstPaidAt) : null, firstObservedPaidAt: row.firstObservedPaidAt ? dateTime(row.firstObservedPaidAt) : null, typeLabel: row.type === 'purchase' ? 'خرید کالا' : 'رزرو پرداخت‌شده', paidAt: dateTime(row.paidAt), attributionReason: attributionReasonLabel(row.unattributedReason), campaignReason: campaignReasonLabel(row.campaignMappingReason), source: valueName(row.source), campaign: row.campaign, vendorKind: valueName(row.vendorKind), vendorId: entityCell(entityRef('vendor', row.vendorId, row.vendorKind), row.vendorId), productId: entityCell(entityRef('product', row.productId), row.productId), serviceId: entityCell(entityRef('service', row.serviceId, row.vendorKind, row.vendorId), row.serviceId), status: valueName(row.status), completedAt: row.completedAt ? dateTime(row.completedAt) : null, cancelledAt: row.cancelledAt ? dateTime(row.cancelledAt) : null, netRevenue: row.netRevenue, refund: row.refund, contribution: row.contribution })) ?? [])
const detailColumns = [col('paymentId', 'شناسه پرداخت', 'text'), col('orderId', 'شناسه سفارش', 'text'), col('bookingId', 'شناسه رزرو', 'text'), col('sessionId', 'شناسه مستعار نشست', 'text'), col('firstPaidAt', 'اولین پرداخت با تاریخچه تأییدشده', 'text'), col('firstObservedPaidAt', 'اولین پرداخت مشاهده‌شده', 'text'), col('typeLabel', 'نوع', 'text'), col('paidAt', 'پرداخت', 'text'), col('source', 'منبع', 'text'), col('campaign', 'کمپین', 'text'), col('attributionReason', 'وضعیت انتساب', 'text'), col('campaignReason', 'وضعیت کمپین', 'text'), col('vendorKind', 'نوع Vendor', 'text'), col('vendorId', 'Vendor', 'text'), col('productId', 'محصول', 'text'), col('serviceId', 'خدمت', 'text'), col('status', 'وضعیت', 'text'), col('completedAt', 'انجام خدمت', 'text'), col('cancelledAt', 'لغو', 'text'), col('netRevenue', 'درآمد خالص', 'money'), col('refund', 'بازپرداخت', 'money'), col('contribution', 'مشارکت', 'money')]
const pivotRow = ref('campaign'), pivotSecondary = ref(''), pivotColumn = ref('month'), pivotMeasures = ref<string[]>(['netRevenue'])
const pivotMeasureLabels: Record<string, string> = { netRevenue: 'درآمد خالص', contribution: 'حاشیه مشارکت', refund: 'بازپرداخت' }
const pivotConfig = computed(() => ({ rowDimensions: [pivotRow.value, ...(pivotSecondary.value ? [pivotSecondary.value] : [])], columnDimensions: [pivotColumn.value], measures: [...pivotMeasures.value] }))
const pivot = computed(() => {
  const data = report.value?.details.conversions ?? [], config = pivotConfig.value
  if (report.value?.quality.warnings.some(warning => warning.startsWith('Facts are truncated;')) || !data.length || data.length > 10000 || !config.measures.length || new Set([...config.rowDimensions, ...config.columnDimensions]).size !== config.rowDimensions.length + config.columnDimensions.length) return null
  try { return buildMarketingPivot(data.map(row => ({ ...row, month: tehranDay(new Date(row.paidAt)).slice(0, 7), campaign: row.campaign ?? 'نامشخص', source: row.source ?? 'نامشخص', city: row.city ?? 'نامشخص', vendorKind: row.vendorKind ?? 'نامشخص' })), config.rowDimensions, config.columnDimensions, config.measures) } catch { return null }
})
const pivotError = computed(() => {
  const config = pivotConfig.value
  if (report.value?.quality.warnings.some(warning => warning.startsWith('Facts are truncated;'))) return 'داده گزارش ناقص است؛ برای محاسبه جمع مبالغ، بازه یا فیلتر را محدود کنید.'
  if (!config.measures.length) return 'حداقل یک شاخص جمع‌پذیر انتخاب کنید.'
  if (new Set([...config.rowDimensions, ...config.columnDimensions]).size !== config.rowDimensions.length + config.columnDimensions.length) return 'بُعدهای سطر و ستون باید متفاوت باشند.'
  if ((report.value?.details.conversions.length ?? 0) > 10000) return 'بیش از ۱۰٬۰۰۰ تبدیل در این بازه است؛ بازه یا فیلتر را محدود کنید.'
  if (pivot.value && 1 + (pivot.value.columns.length + 1) * config.measures.length > 24) return 'خروجی بیش از ۲۴ ستون دارد؛ تعداد شاخص‌ها یا گستره فیلتر را محدود کنید.'
  return ''
})
const pivotColumns = computed(() => [col('label', 'گروه', 'text'), ...(pivot.value?.columns.flatMap((column, index) => pivotMeasures.value.map(measure => col(`cell${index}_${measure}`, `${column.values.join(' / ')} · ${pivotMeasureLabels[measure]}`, 'money'))) ?? []), ...pivotMeasures.value.map(measure => col(`total_${measure}`, `جمع · ${pivotMeasureLabels[measure]}`, 'money'))])
const pivotRows = computed(() => pivot.value?.rows.map(row => ({ label: row.values.join(' / '), ...Object.fromEntries(pivot.value!.columns.flatMap((column, index) => pivotMeasures.value.map(measure => [`cell${index}_${measure}`, row.cells[column.key]?.[measure] ?? null]))), ...Object.fromEntries(pivotMeasures.value.map(measure => [`total_${measure}`, row.totals[measure]])) })) ?? [])
const sourceLabel = (id: string) => valueName(id)
function warningText(value: string) {
  const known: Record<string, string> = {
    'Daily ad-spend coverage is incomplete for one or more summaries; CAC and ROAS are withheld for each summary missing an explicit spend row on any selected day. Observed spend remains a partial imported sum.': 'پوشش روزانه هزینه برای یک یا چند بخش ناقص است؛ CAC و ROAS همان بخش تا وجود ردیف صریح برای همه روزهای انتخاب‌شده نمایش داده نمی‌شوند. مبلغ هزینه فقط جمع ردیف‌های واردشده است.',
    'Daily rows only establish calendar coverage; completeness across ad platforms, accounts, campaigns and zero-spend days must be supplied and confirmed by the owner. Missing days are never inferred as zero.': 'ردیف روزانه فقط پوشش تقویمی را نشان می‌دهد؛ پوشش پلتفرم‌ها، حساب‌ها، کمپین‌ها و روزهای هزینه صفر را مالک داده باید تأیید کند. روز بدون ردیف، صفر نیست.',
    'Funnel step counts use the broader session/event population without verified vendor/city scope; funnel rates and drop-off are unavailable for this selection.': 'نشست‌ها و مراحل رویداد به شهر یا Vendor متصل نیستند؛ شمار و نرخ قیف در این برش تأیید نمی‌شود و در جدول و خروجی نامشخص می‌ماند.',
    'Facts are truncated; totals are partial and financial ratios are unavailable.': 'داده از سقف دریافت گذشته است؛ جمع‌ها جزئی و نسبت‌های مالی ناموجود هستند.',
    'The full 30-day attribution history is unavailable; CAC and ROAS are withheld.': 'سابقه کامل ۳۰ روز انتساب موجود نیست؛ CAC و ROAS نمایش داده نمی‌شوند.',
    'Attribution is incomplete across the selected period and business dimensions; CAC and ROAS are withheld, including source/campaign slices with no assigned conversions.': 'پوشش انتساب در بازه و بُعدهای کسب‌وکار ناقص است؛ CAC و ROAS، از جمله برای برش منبع یا کمپین بدون تبدیل منتسب، نمایش داده نمی‌شوند.',
    'Some conversions have no campaign mapping; campaign CAC and ROAS are withheld.': 'برخی تبدیل‌ها نگاشت کمپین ندارند؛ CAC و ROAS کمپین نمایش داده نمی‌شوند.',
    'Ad spend has no device, city or vendor dimensions; spend and acquisition cost ratios are unavailable for this filter.': 'هزینه تبلیغات بُعد دستگاه، شهر یا Vendor ندارد؛ هزینه و نسبت‌های جذب برای این فیلتر ناموجود هستند.',
    'No imported spend covers this selection; missing spend is not zero.': 'برای این انتخاب فایل هزینه‌ای وجود ندارد؛ هزینه ناموجود به معنی صفر نیست.',
    'Sessions lack vendor dimensions; session counts are the broader acquisition population and vendor conversion rates are unavailable.': 'نشست‌ها بُعد Vendor ندارند؛ شمارش نشست مربوط به جمعیت گسترده‌تر جذب است و نرخ تبدیل Vendor ناموجود است.',
    'Customer identity or first-payment history is incomplete; customer acquisition and cohort coverage are limited.': 'هویت مشتری یا سابقه اولین پرداخت ناقص است؛ پوشش جذب مشتری و گروه‌های ورود محدود است.',
    'Cohorts include identified customers with an explicit firstPaidAt in the selection; immature horizons are excluded. LTV is observed revenue per customer over 30/60/90 days, not a lifetime prediction.': 'گروه‌ها فقط مشتری شناسایی‌شده با اولین پرداخت صریح در بازه را شامل می‌شوند؛ افق نارس حذف می‌شود. LTV درآمد مشاهده‌شده ۳۰/۶۰/۹۰ روز است.',
    'Funnels require ordered steps in the same explicit session within 24 hours; unavailable events are not proof of no activity.': 'قیف به مراحل مرتب در همان نشست صریح و در ۲۴ ساعت نیاز دارد؛ رویداد ناموجود به معنی نبود فعالیت نیست.',
    'Spend coverage is user supplied; absence of a daily row is not evidence of zero spend.': 'پوشش هزینه را مالک فایل تعیین می‌کند؛ نبود ردیف روزانه، صفر بودن هزینه را ثابت نمی‌کند.',
    'Comparison facts are unavailable; comparison has not been estimated.': 'داده دوره مقایسه در دسترس نیست؛ عدد مقایسه تخمین زده نشده است.',
    'Conversion counts show observed paid records only; unavailable commerce sources and truncation can make these counts partial.': 'تعداد تبدیل فقط پرداخت‌های مشاهده‌شده است؛ قطع منبع مالی یا محدودیت دریافت می‌تواند این تعداد را ناقص کند.',
    'Conversion-event reconciliation requires the exact payment ID, conversion type and explicitly captured checkout session. Legacy events without payment IDs or callbacks observed on a different session remain unmatched; client telemetry never replaces financial records.': 'تطبیق رویداد به شناسه دقیق پرداخت، نوع تبدیل و همان نشست ثبت‌شده در checkout نیاز دارد. رویداد قدیمی یا بازگشت در نشست دیگر نامنطبق است؛ رویداد مرورگر جایگزین رکورد مالی نیست.'
  }
  if (known[value]) return known[value]
  if (value.startsWith('Source unavailable: ')) return `منبع در دسترس نیست: ${sourceLabel(value.slice(20))}`
  if (/^Budget .+: full month actuals are unavailable\.$/.test(value)) return 'پوشش عملکرد کامل ماه برای یک بودجه موجود نیست.'
  return 'پوشش یکی از داده‌های این گزارش محدود است؛ آخرین داده منابع و تعریف شاخص‌ها را بررسی کنید.'
}
const exportFormats: ExportFormat[] = ['csv', 'xlsx', 'json', 'pdf', 'print']
function download(blob: Blob, name: string) { const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
const printCleanups = new Set<() => void>()
function printBlob(blob: Blob) {
  const url = URL.createObjectURL(blob), frame = document.createElement('iframe')
  frame.title = 'چاپ گزارش مارکتینگ'; frame.setAttribute('aria-hidden', 'true'); frame.setAttribute('sandbox', 'allow-same-origin allow-modals')
  Object.assign(frame.style, { position: 'fixed', inlineSize: '1px', blockSize: '1px', insetInlineStart: '0', insetBlockEnd: '0', opacity: '0', pointerEvents: 'none', border: '0' })
  const cleanup = () => { frame.remove(); URL.revokeObjectURL(url); printCleanups.delete(cleanup) }
  printCleanups.add(cleanup)
  frame.addEventListener('load', () => { try { frame.contentWindow?.focus(); frame.contentWindow?.print() } catch { exportError.value = 'بازکردن چاپ ممکن نشد؛ فایل PDF را دریافت کنید.' } }, { once: true })
  frame.src = url; document.body.appendChild(frame); setTimeout(cleanup, 60000)
}
async function exportReport(format: ExportFormat) {
  if (!report.value || exporting.value) return
  if (board.value === 'campaigns' && pivotError.value) { exportError.value = pivotError.value; return }
  const id = ++exportRequest; exporting.value = format; exportError.value = ''; exportController = new AbortController()
  try {
    const blob = await $fetch<Blob>('/api/marketing/export', { method: 'POST', body: { filters: report.value.filters, board: board.value, format, ...(board.value === 'campaigns' ? { pivot: pivotConfig.value } : {}) }, responseType: 'blob', signal: exportController.signal })
    if (disposed || id !== exportRequest) return
    if (format === 'print') { printBlob(blob); return }
    const extension = format === 'csv' && /zip/i.test(blob.type) ? 'zip' : format
    download(blob, `marketing-${board.value}-${report.value.filters.from}-${report.value.filters.to}.${extension}`)
  } catch (cause) { if (!disposed && id === exportRequest) exportError.value = format === 'pdf' && statusOf(cause) === 503 ? 'ساخت PDF به پیکربندی سرویس PDF و فونت فارسی نیاز دارد؛ فعلاً از چاپ یا XLSX استفاده کنید.' : statusOf(cause) === 501 ? 'این قالب خروجی هنوز در سرور فعال نیست؛ قالب دیگری را انتخاب کنید.' : requestError(cause) }
  finally { if (!disposed && id === exportRequest) exporting.value = '' }
}
async function exportPng() {
  if (!report.value || exporting.value) return
  const snapshot = report.value, id = ++exportRequest; exporting.value = 'png'; exportError.value = ''
  try {
    await document.fonts.ready
    if (disposed || id !== exportRequest) return
    const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 1160
    const context = canvas.getContext('2d'); if (!context) throw new Error('canvas')
    context.fillStyle = '#1c1c1e'; context.fillRect(0, 0, canvas.width, canvas.height); context.direction = 'rtl'; context.textAlign = 'right'
    const draw = (text: string, y: number, size = 23, color = '#ebebf5') => { context.fillStyle = color; context.font = `${size}px "Yekan Bakh", Tahoma, sans-serif`; context.fillText(text, 1530, y, 1460) }
    draw('تحلیل و رشد مارکتینگ · خلاصه ' + boardLabel.value, 75, 36, '#ff8a3d')
    draw(`${snapshot.filters.from} تا ${snapshot.filters.to} · تهران · تومان`, 130)
    draw(`دریافت: ${dateTime(generatedAt.value)} · نسخه ${count(reportVersion.value)}`, 176)
    const selections = Object.entries(snapshot.filters).map(([key, value]) => `${key}: ${value || 'همه'}`).join(' | ')
    draw(selections.slice(0, 200), 222, 17)
    draw(selections.slice(200), 254, 17)
    headlineMetrics.value.forEach((metric, index) => draw(`${metric.name}: ${metricValue(metric.id)}`, 322 + index * 55, 28))
    draw('شاخص‌ها خلاصه همین فیلتر هستند؛ جدول‌ها در XLSX/JSON/CSV دریافت می‌شوند.', 815, 21)
    draw(`نکته‌های اعتبار داده: ${count(snapshot.quality.warnings.length)}`, 862, 22, '#ffd60a')
    snapshot.quality.warnings.slice(0, 3).forEach((warning, index) => draw(warningText(warning), 906 + index * 46, 18))
    draw('اعداد نامشخص صفر نیستند. تعاریف و پوشش کامل در داشبورد و خروجی داده موجود است.', 1090, 20)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('canvas'); if (!disposed && id === exportRequest) download(blob, `marketing-${board.value}-summary.png`)
  } catch { if (!disposed && id === exportRequest) exportError.value = 'ایجاد تصویر خلاصه ممکن نشد؛ از خروجی PDF یا JSON استفاده کنید.' }
  finally { if (!disposed && id === exportRequest) exporting.value = '' }
}
function followSectionLink(event: MouseEvent) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return
  const anchor = event.target instanceof Element ? event.target.closest('a[href^="#marketing-"]') : null
  if (anchor) revealAnchor(anchor.getAttribute('href') ?? '')
}
function revealAnchor(hash: string) {
  if (hash === '#marketing-saved-title' || hash === '#marketing-alert-title') task.value = 'saved'
  else if (hash === '#marketing-workspace-title') task.value = 'planning'
  else return
  void nextTick(() => {
    const target = document.getElementById(hash.slice(1))
    if (!target) return
    target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start', behavior: 'auto' })
  })
}
watch(() => route.hash, revealAnchor)
onMounted(() => { revealAnchor(route.hash); loadReport(); loadWorkspace() })
onBeforeUnmount(() => { disposed = true; reportRequest++; workspaceRequest++; exportRequest++; reportController?.abort(); workspaceController?.abort(); mutationController?.abort(); exportController?.abort(); for (const cleanup of printCleanups) cleanup() })
</script>

<style scoped src="~/assets/css/marketing.css"></style>


<style scoped>
.history-link { display: inline-flex; align-items: center; min-block-size: 44px; padding-inline: 12px; color: var(--tint-text); text-decoration: underline; text-underline-offset: 4px; }
.history-link:hover { color: var(--label); }
</style>
