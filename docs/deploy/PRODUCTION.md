# راه‌اندازی Tarantula روی سرور و روشن‌کردن ردیابی webapp پاستیل

وضعیت فعلی (۲۰۲۶-۱۱-۲۱): API و پنل فاز یک روی سرور واقعی در `/root/tarantula` منتشر شدند. چهار گزارش پایه و دادهٔ مالی فقط‌خواندنی پاسخ موفق دارند. ذخیرهٔ هدف‌ها روی volume پایدار `console-goals` است. پنل محلی `http://localhost:3001` از تونل SSH پورت `5081` به همان API سرور وصل است؛ برای ادامهٔ اتصال، پنجرهٔ SSH باید باز بماند. جزئیات تحویل و آزمون‌ها در [`PHASE1_METRICS_FA.md`](../analytics/PHASE1_METRICS_FA.md) است.

در این انتشار از نشست SSH تعاملی PuTTY با connection sharing استفاده شد؛ رمز در پنجرهٔ خود SSH وارد شد و رمز ذخیره‌شدهٔ استقرار خوانده نشد. پیش از تعویض، imageهای `pre-phase1` و فایل Compose قبلی روی سرور برای بازگشت نگه داشته شدند. تنظیمات و نشست‌های پنل تولید حفظ شدند.

## با Pastil Deploy (روش پیشنهادی بعد از اولین نصب)

نسخهٔ جدید اپ، دو کارت مستقل **Tarantula API** و **Tarantula Panel** دارد. اولی `scripts/Deploy-Tarantula.ps1 -Service api` و دومی `-Service console` را اجرا می‌کند. آرشیوها به‌ترتیب `tarantula-api-only.tar.gz` و `tarantula-console-only.tar.gz` هستند و Skip Build هر کارت فقط از آرشیو همان سرویس استفاده می‌کند. استقرار پنل با `--no-deps console` انجام می‌شود؛ استقرار API پنل را انتخاب نمی‌کند. حالت ترکیبی فقط از CLI با `-Service all` یا بدون پارامتر سرویس در دسترس است.

اسکریپت، ماژول امنیتی را از `$PSHOME` همان PowerShell بارگذاری می‌کند. این کار خطای تداخل type data بین Windows PowerShell 5.1 و مسیر ماژول‌های PowerShell 7 به‌ارث‌رسیده از برنامهٔ راه‌انداز را رفع می‌کند. پیام خطای قبلی «Stored credential could not be decrypted» ممکن بود ناشی از بارگذاری‌نشدن ماژول باشد، نه خرابی رمز ذخیره‌شده. آزمون `scripts/Test-SecurityModule.ps1` فقط یک مقدار آزمایشی را رمزگذاری می‌کند و رمز واقعی را نمی‌خواند.

در تب Deploy دو کارت **Tarantula API** و **Tarantula Panel** وجود دارد؛ تب Git همچنان یک مخزن **Tarantula** دارد. آیکن کلید رمز مشترک SSH را رمزنگاری‌شده ذخیره می‌کند و همان‌جا متوقف می‌شود؛ Deploy هر کارت image همان سرویس را روی PC می‌سازد، آپلود می‌کند و کنترل سلامت مربوط به آن را انجام می‌دهد. اسکریپت: `scripts\Deploy-Tarantula.ps1` (تنظیم سرور در `scripts\.env.deploy`، git-ignored). `.env.prod` سرور را فقط اگر نباشد (یا با `-ForceEnv`) می‌فرستد و همیشه با LF. nginx و گواهی `t.pastil.pet` را دست نمی‌زند.

## پنل روی t.pastil.pet با ورود ادمین‌های پاستیل

- `https://t.pastil.pet` پنل را نشان می‌دهد و فقط `POST /v1/collect` برای بازدیدکننده‌ها عمومی است (nginx: `deploy/nginx.t.pastil.pet.conf`).
- ورود: شماره‌ی موبایل ← (اگر حساب تأیید دومرحله‌ای دارد، کد پیامکی) + رمز، **همه را خود API پاستیل بررسی می‌کند** (`/api/Account/userrole`, `userdetail`, `otp`, `signin`, `PermissionMenu/Actions`). تارانتولا رمز یا توکن پاستیل را نگه نمی‌دارد: بعد از تأیید، توکن را `signout` می‌کند و فقط یک کوکی امضاشده‌ی ۱۲ ساعته (`tk_session`، httpOnly، SameSite=Strict) می‌دهد.
- فقط کسی وارد می‌شود که نقشش مجوز ناحیه‌ی Admin دارد (یا ادمین اصلی است). ادمین اصلی همیشه کد پیامکی هم می‌خواهد (مثل خود پاستیل).
- همه‌ی مسیرهای `/api/*` (به‌جز `/api/auth/*`) بدون نشست ۴۰۱ می‌دهند، از جمله جریان زنده؛ فقط صفحه‌ی ورود و فایل‌های ثابت عمومی‌اند.
- محدودیت: ۱۲ تلاش در ۱۰ دقیقه برای هر IP، ۸ برای هر شماره، و ۳ پیامک در ۱۰ دقیقه برای هر شماره (علاوه بر محدودیت‌های خود پاستیل). رمز غلط ۵ بار در ۱۵ دقیقه حساب را در خود پاستیل موقتاً می‌بندد.
- **اثر جانبی شناخته‌شده:** هر ورود به پاستیل نشست‌های هم‌نوع را می‌بندد. تارانتولا به‌عنوان «کلاینت» وارد می‌شود، پس نشست **وب‌اپ/اپ** همان ادمین بسته می‌شود و نشست **پنل پاستیل** باز می‌ماند. راه بی‌اثرتر (آینده): یک endpoint «بررسی رمز بدون صدور توکن» در بک‌اند پاستیل.
- باطل‌کردن همه‌ی نشست‌ها: `CONSOLE_SESSION_SECRET` را در `.env.prod` سرور عوض کنید و `docker compose ... up -d`.
- کلید امضا (`CONSOLE_SESSION_SECRET`) را `Deploy-Tarantula.ps1` اولین بار روی خود سرور می‌سازد.

## چه چیزی آماده است

| فایل | کار |
|---|---|
| `Dockerfile` | ساخت API (بدون هیچ راز داخل image) |
| `deploy/docker-compose.prod.yml` | ClickHouse (سقف حافظه‌ی ۲GB) + API؛ هر دو فقط روی `127.0.0.1` |
| `deploy/.env.prod` | **کلیدها و رمز تازه ساخته شد** (git-ignored). مقدارها هرگز چاپ نشدند |
| `deploy/Caddyfile.example`، `deploy/nginx.example.conf` | فقط `POST /v1/collect` را عمومی می‌کند؛ خواندن (`/v1/live`، `/v1/business`) داخلی می‌ماند |
| `ProductionGuard` | بیرون از Development اگر کلید/رمز توسعه یا `AllowedOrigins` خالی باشد اصلاً بالا نمی‌آید |

## مراحل (به ترتیب)

### ۱) یک ساب‌دامنه
DNS: `t.pastil.pet` (یا هر نام دیگر) → IP همان سرور برنامه. اگر نام دیگری می‌خواهید، در Caddyfile/nginx و `NUXT_PUBLIC_TARANTULA_ENDPOINT` عوض کنید.

### ۲) فایل‌ها را به سرور ببرید (ترمینال خودتان، PowerShell)
```powershell
scp -r D:\WorkSpace\Projects\Tarantula\Dockerfile D:\WorkSpace\Projects\Tarantula\Directory.Build.props D:\WorkSpace\Projects\Tarantula\Tarantula.sln D:\WorkSpace\Projects\Tarantula\src D:\WorkSpace\Projects\Tarantula\deploy root@<server>:/root/tarantula/
```
(پوشه‌های `bin`/`obj` را اگر دارید پیش از آن پاک کنید؛ `.dockerignore` هم در سرور لازم است: `scp D:\WorkSpace\Projects\Tarantula\.dockerignore root@<server>:/root/tarantula/`.)

### ۳) روی سرور (ترمینال SSH سرور، bash)
```bash
cd /root/tarantula/deploy
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
curl -s http://127.0.0.1:5080/v1/live -H "X-Tarantula-Read-Key: $(grep PASTIL_READ_KEY .env.prod | cut -d= -f2)"
```
باید `{"onlineUsers":0,...}` ببینید.

### ۴) پروکسی
مثال Caddy را در Caddyfile سرور اضافه کنید (یا nginx)، سپس reload. تست از بیرون:
```bash
curl -i -X POST https://t.pastil.pet/v1/collect   # باید 401 بدهد (کلید ندارد) نه 404
curl -i https://t.pastil.pet/v1/live               # باید 404 بدهد (خواندن عمومی نیست)
```

### ۵) وب‌اپ را با ردیابی بسازید و deploy کنید (ترمینال خودتان)
در `webapp\.env` (روی ماشین build) این‌ها را بگذارید، **به‌جای مقدارهای localhost فعلی**:
```
NUXT_PUBLIC_TARANTULA_ENABLED=true
NUXT_PUBLIC_TARANTULA_KEY=<مقدار PASTIL_WRITE_KEY از deploy\.env.prod>
NUXT_PUBLIC_TARANTULA_ENDPOINT=https://t.pastil.pet
NUXT_PUBLIC_TARANTULA_CONSENT=analytics
```
سپس همان فرایند همیشگی: `webapp\scripts\Deploy-Webapp.ps1`. (آدرس collect باید هنگام build تنظیم باشد چون به CSP می‌رود.)

### ۶) کنسول
کنسول فعلاً فقط محلی است. برای دیدن داده‌ی زنده‌ی سرور، در `console` متغیرهای `NUXT_API_BASE` را به API سرور (از طریق تونل SSH یا شبکه‌ی داخلی) و `NUXT_READ_KEY` را به مقدار `PASTIL_READ_KEY` بدهید؛ آن را عمومی نکنید.

## کنترل بعد از روشن‌شدن
- در مرورگر وب‌اپ واقعی یک صفحه باز کنید → در Network درخواست `POST https://t.pastil.pet/v1/collect` با 202.
- کنسول → نمای کلی → «همین لحظه آنلاین‌اند» ≥ ۱.
- اگر کنسول خطای CORS داد: `AllowedOrigins` در `.env.prod` باید دقیقاً origin وب‌اپ باشد (`https://app.pastil.pet`).

## حریم خصوصی (مصوب فعلی)
رضایت `analytics` برای همه: شناسه‌ی ناشناس و session، **بدون پیوند به User واردشده**؛ آدرس‌ها بدون query/fragment؛ کلیک بدون متن. برای پیوند با User و Vendor بعداً بنر رضایت + بررسی حقوقی لازم است.

## بازگشت
وب‌اپ: `NUXT_PUBLIC_TARANTULA_ENABLED=false` و deploy دوباره (یا برگرداندن `.output-backup-<stamp>` که اسکریپت می‌سازد). سرور: `docker compose -f docker-compose.prod.yml down` (داده‌ی ClickHouse در volume می‌ماند؛ `-v` آن را پاک می‌کند).


## Panel base image registry

A 403 while resolving docker.io/library/node:24-alpine occurs before application compilation. The console Dockerfile and both local/explicit remote deployment paths now default to the official Docker Node image on ECR Public: public.ecr.aws/docker/library/node:24-alpine. Node remains 24 Alpine; no global Docker settings, proxy or login is changed.

Deploy-Tarantula.ps1 accepts -ConsoleNodeImage. It can also read TARANTULA_NODE_IMAGE from scripts/.env.deploy or the process environment. Only official ECR Public/Docker Hub Node 24 Alpine references, optionally pinned by sha256, are accepted. The Dockerfile accepts the equivalent NODE_IMAGE build argument. This does not automatically enable the optional remote build.

No pull, build, test or deployment was performed for this change. Registry reachability on the user's Docker network remains to be confirmed by the next user-run panel deployment with Skip Build off. If ECR Public also fails, preserve its exact registry error; do not replace images with an untrusted mirror or disable TLS verification.

Publisher reference: https://gallery.ecr.aws/docker/library/node
