# بوت التعدين على TON (Telegram Mini App)

## الفكرة
- **التعدين بالمستويات:** المستوى بيتحدد برصيد العملة في المحفظة المربوطة. المستوى 1 مجاني (600 عملة في اليوم)، ولحد 500 مستوى.
  - التعدين اليومي = `600 + 90 × (المستوى − 1)^1.5`
  - الرصيد المطلوب = `116 × (المستوى − 1)^2.2`
- **جلسات التعدين:** الجلسة 8 ساعات، وبعدها المستخدم يرجع يجمع ويبدأ من جديد.
- **التحويل اليومي:** كل يوم يتحوّل **1%** من المُعدَّن لرصيد قابل للسحب، و**2.5%** مع الـ NFT. ده بشرط الاحتفاظ بـ 2500 في المحفظة يومين ورا بعض.
  - **الجدول:** يوم لأول 100، ويوم لأول 200 في الرانك (`DISTRIBUTION_SCHEDULE`).
  - **سقف يومي:** `DAILY_DISTRIBUTION_CAP`.
- **أولوية السحب** للي محتفظ بـ 5000.
- **الإحالات:** الإحالة بتبقى ناجحة لما المدعو يربط محفظته ويحتفظ بـ 2500 لمدة 3 أيام، وفيه مكافآت عند الوصول لأعداد معينة.
- **المهام:** الانضمام للقناة، وتسجيل الدخول اليومي.
- **الرانك** = إحالات ناجحة × 100 + (الرصيد ÷ 100) + أيام النشاط × 10.
- **عجلة الحظ:** نص تون، والاحتمالات مكتوبة قدام المستخدم.
- **المسابقة الأسبوعية:** 5 إحالات + 0.05 تون، وجايزة 500k لـ 20 فايز. السحب يقدر أي حد يتأكد من عدالته.
- **NFT** بـ 3 تون.

كل الأرقام دي في الإعدادات (`server/src/config.ts`)، وتقدر تغيّرها بمتغيّرات البيئة.

## الهيكل
```
server/   API (Fastify) + بوت تليجرام (grammY) + الجدولة
  src/modules/   كل وحدة في ملف: mining, levels, daily, referrals, tasks, ranking,
                 withdrawals, payments, wheel, contest, nft, swap, wallet, identity, antiSybil, chain
  src/db/schema.ts       جداول قاعدة البيانات
  src/vercel.ts          نقطة الدخول على Vercel
  test/          اختبارات على Postgres في الذاكرة
webapp/   الـ Mini App (React + Vite + TON Connect)
spec/     التقسيم والمواصفات
```

## التشغيل محلياً
```bash
npm install
npm test                                   # الاختبارات
cd server && npx tsx scripts/preview.ts    # API ببيانات تجريبية على :8080
cd webapp && npx vite                      # افتح http://localhost:5173/?dev=1
```

## الإطلاق على Vercel
المشروع جاهز لـ Vercel: الواجهة على الدومين، والـ API والبوت فانكشن واحدة تحت `/api`، والمهام اليومية بـ Vercel Cron.

1. **قاعدة البيانات:** اعمل مشروع على Supabase (أو Neon). خد رابط الاتصال من Connect، واختار **Transaction pooler** (منفذ 6543).
2. **في Vercel:** افتح Project، وبعدين Settings، وبعدين Environment Variables، وضيف:

   | المتغير | القيمة |
   |---|---|
   | `BOT_TOKEN` | التوكن من @BotFather |
   | `BOT_USERNAME` | يوزر البوت من غير @ |
   | `DATABASE_URL` | رابط Supabase |
   | `WEBAPP_URL` | رابط مشروعك على Vercel، مثلاً `https://mining-xxx.vercel.app` |
   | `TON_PROOF_DOMAIN` | نفس الدومين من غير `https://` |
   | `TELEGRAM_WEBHOOK_SECRET` | كلام عشوائي طويل (حروف وأرقام بس) |
   | `CRON_SECRET` | كلام عشوائي طويل |
   | `CHANNEL_USERNAME` | قناتك، مثلاً `@my_channel` |
   | `ADMIN_IDS` | رقم حسابك على تليجرام |
   | `NODE_ENV` | `production` |
   | `TON_NETWORK` | `testnet` لحد الإطلاق |
   | `TONAPI_KEY` | من tonapi.io |
   | `TREASURY_ADDRESS` | محفظة الخزنة اللي بتستقبل التون |

   وبعدين اعمل **Redeploy**.
3. **البوت:** أول ما حد يفتح أي رابط تحت `/api`، البوت بيربط نفسه بتليجرام لوحده. تقدر تفتح `https://<الدومين>/api/health` مرة.
4. **في @BotFather:** اكتب `/newapp` أو افتح Bot Settings، وبعدين Configure Mini App، وحط رابط Vercel. وخلي البوت أدمن في قناتك.
5. **لما العملة تنزل:** حط `JETTON_MASTER_ADDRESS` و`TREASURY_MNEMONIC`، وبعدين Redeploy.

**ملاحظة:** الخطة المجانية في Vercel بتشغّل الـ Cron مرة في اليوم، فالتوزيع اليومي والسحوبات بيتعملوا مرة في اليوم. مدفوعات التون بتتأكد لحظة الدفع. والأدمن يقدر يشغّل السحوبات بإيده من `POST /api/admin/process`.

## الإطلاق على سيرفر عادي (بديل)
1. Postgres (مثلاً Supabase) وسيرفر Node 22.
2. انسخ `server/.env.example` لـ `server/.env` واملأه.
3. `npm run build`، وبعدين `node server/dist/index.js`. الجداول بتتعمل لوحدها.
4. ارفع `webapp/dist` على أي استضافة HTTPS.
5. في @BotFather: اعمل Mini App بالرابط، وخلي البوت أدمن في القناة علشان يقدر يتحقق من الانضمام.
6. لما تعمل العملة: حط عنوان عقدها في `JETTON_MASTER_ADDRESS`. ده المكان الوحيد اللي محتاج يتغيّر.
