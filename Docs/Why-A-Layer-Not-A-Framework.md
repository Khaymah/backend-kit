<div dir="rtl">

# ليه layer فوق Bun + Hono، مش framework جديد

> آخر تحديث: &lrm;2026-12-25. كود القياس والنتايج الخام في [`Benchmark/`&lrm;](Benchmark/).

## السؤال

كنا بنفكر نبني backend framework خاص: core سريع مكتوب بلغة native، والكود اللي فوقه TS أو JS. قبل ما نكتب سطر، عملنا حاجتين: قسنا الموجود، وراجعنا كود مشاريعنا. النتيجتين مع بعض غيّروا القرار.

## الخلاصة

1. **الـ runtime بيفرق أكتر من الـ framework.** في قياسنا، Hono على Bun حوالي 2.5 مرة قد Hono على Node في الـ endpoints الخفيفة.
2. **الـ frameworks على نفس الـ runtime قريبين من بعض.** الفروق بين Hono و Elysia و Bun من غير framework طلعت جوه تذبذب القياس، ومن غير فايز ثابت.
3. **أسرع حاجة قسناها هي uWebSockets.js على Node:** من 1.6 لـ 1.9 مرة قد Hono على Bun في الـ endpoints الخفيفة. بس الفرق اختفى في endpoint بيرجّع 20 صف من قاعدة البيانات.
4. **الفجوة في مشاريعنا ماكانتش السرعة.** كانت الكود اللي بيتكتب من الأول في كل مشروع.

القرار: layer صغيرة فوق Bun + Hono + Drizzle، مش framework ولا HTTP engine. الـ layer دي هي الـ package اللي في الـ repo ده.

## الأرقام المنشورة بتقول إيه

الأرقام دي منقولة زي ما كانت منشورة يوم &lrm;2026-12-24، وبتتغير مع كل إصدار. كل مصدر اتشغّل على جهاز مختلف، فالجداول ماتتقارنش ببعض. راجع المصدر قبل ما تعتمد على رقم.

| المصدر | مين بيشغّله | اللي طلع منه |
|---|---|---|
| [bun-http-framework-benchmark](https://github.com/SaltyAom/bun-http-framework-benchmark) | صاحب Elysia | Hono على Bun 1.83 مرة قد Hono على Node. Elysia على Bun 2.18 مرة قد Elysia على Node. على Bun: Elysia أعلى من Hono بـ 26%، و Hono أقل من Bun من غير framework بـ 3.5% |
| [fastify/benchmarks](https://github.com/fastify/benchmarks) | فريق Fastify، على Node بس | الفرق بين Fastify و Hono و Elysia على Node حوالي 6% |
| [Encore](https://dev.to/encore/encorets-3x-faster-than-elysiajs-hono-48hj) و [Elysia](https://elysiajs.com/blog/elysia-v-encore) | كل طرف شغّل نفس الـ benchmark | كل طرف نشر نتيجة هو فيها الأسرع. مفيش طرف محايد شغّل الاتنين |

القراءة: تغيير الـ runtime من Node لـ Bun بيدّي حوالي الضعف. تغيير الـ framework على نفس الـ runtime بيدّي من 6% لـ 26%. وكل ده على اختبارات من نوع hello world.

## هل uWebSockets.js بتشتغل على Bun؟

لأ.

- المكتبة native addon معمولة لـ Node. جرّبنا النسخة 20.70.0: اشتغلت على Node 22.24، وفشلت في التحميل على Bun 1.4.5.
- حسب [README بتاع uWebSockets.js](https://github.com/uNetworking/uWebSockets.js)، الـ HTTP في Bun نفسه مبني على fork من نفس المحرك.

يعني اللي عايز uWebSockets.js لازم يشتغل على Node.

## قياسنا

**قبل الأرقام:** ده قياس صغير على جهاز واحد، مش ترتيب للـ frameworks. حدوده مكتوبة بالتفصيل في القسم اللي بعده، وأي فرق أقل من حوالي 20% هنا ماينفعش يتاخد كدليل.

### الإعداد

- الجهاز: container فيه 4 vCPU (Intel Xeon 2.10GHz) و 16 GB.
- التوزيع: السيرفر على cores 0 و 1. الـ load generator ([oha](https://github.com/hatoo/oha) 1.17.0) و PostgreSQL 16 على cores 2 و 3.
- الحمل: 100 connection، ثانيتين warmup وبعدهم 8 ثواني قياس، 3 مرات لكل اختبار بالتبادل بين السيرفرات.
- كل سيرفر process واحد، واستهلك من 1.0 لـ 1.3 core.
- الصحة: 72 تشغيل، كلهم رجّعوا 200 لكل request.
- الإصدارات: Bun 1.4.5، Node 22.24.0، Hono 5.0.5، Elysia 1.4.34، uWebSockets.js 20.70.0، postgres.js 4.3.0، &lrm;`@hono/node-server` 2.2.0.

| الاختبار | بيعمل إيه |
|---|---|
| `json-get` | بيقرا path param و query param ويرجّع JSON |
| `json-post` | بيقرا JSON body، يجمع array من 10 أرقام، ويرجّع JSON |
| `db-get` | `SELECT` لصف واحد بالـ primary key ويرجّعه JSON |
| `db-list` | `SELECT` لـ 20 صف ويرجّعهم JSON |

### النتايج

الرقم هو الـ median بالـ requests في الثانية، وبين القوسين أقل وأعلى مرة من التلاتة.

</div>

| السيرفر | `json-get` | `json-post` | `db-get` | `db-list` | الذاكرة بعد الحمل |
|---|---:|---:|---:|---:|---:|
| uWebSockets.js على Node | 107,735 (98,326–117,615) | 88,129 (80,575–88,486) | 28,126 (26,854–28,311) | 11,455 (11,436–14,139) | 94 MB |
| Bun من غير framework | 70,256 (63,813–70,271) | 55,138 (53,768–60,208) | 23,005 (19,498–23,583) | 11,828 (11,173–12,793) | 68 MB |
| Elysia على Bun | 68,720 (66,494–70,505) | 51,081 (44,670–53,075) | 21,230 (18,086–21,528) | 9,885 (9,741–12,583) | 75 MB |
| **Hono على Bun** | **66,726** (63,914–70,377) | **46,968** (46,388–49,378) | **17,709** (17,204–19,754) | **11,765** (10,245–11,999) | 72 MB |
| Hono على Node | 27,210 (25,590–28,444) | 18,665 (15,620–21,855) | 12,358 (11,252–12,761) | 8,967 (7,772–9,555) | 99 MB |

<div dir="rtl">

نفس اختبارات قاعدة البيانات بـ `Bun.sql` (الـ PostgreSQL driver المدمج في Bun) بدل postgres.js:

</div>

| السيرفر | `db-get` | `db-list` |
|---|---:|---:|
| Bun من غير framework | 25,124 (21,710–25,992) | 13,584 (13,414–14,434) |
| Hono على Bun | 21,537 (20,368–21,550) | 12,747 (11,548–13,643) |

<div dir="rtl">

النسب بين الـ medians:

</div>

| المقارنة | `json-get` | `json-post` | `db-get` | `db-list` |
|---|---:|---:|---:|---:|
| uWebSockets.js على Node ÷ Hono على Bun | 1.61 | 1.88 | 1.59 | 0.97 |
| Hono على Bun ÷ Hono على Node | 2.45 | 2.52 | 1.43 | 1.31 |
| Hono على Bun ÷ Bun من غير framework | 0.95 | 0.85 | 0.77 | 0.99 |
| Elysia على Bun ÷ Hono على Bun | 1.03 | 1.09 | 1.20 | 0.84 |

<div dir="rtl">

### القراءة

1. **فرقين بس أكبر من تذبذب القياس:** uWebSockets.js على Node قدام Hono على Bun في الـ endpoints الخفيفة (1.6 لـ 1.9)، و Hono على Bun قدام Hono على Node (حوالي 2.5 في اختباري الـ JSON).
2. **الفرق بيختفي لما الـ handler يعمل شغل حقيقي.** في `db-list` الأربعة الأوائل بين 9.9 ألف و 11.8 ألف، ومدى كل واحد فيهم داخل في التاني. وقت الـ request رايح في قراءة الصفوف وتحويلها لـ JSON، والـ HTTP layer بقى جزء صغير.
3. **بين Elysia و Hono مفيش فايز ثابت:** &lrm;+3% و &lrm;+9% و &lrm;+20% و &lrm;−16%، وكلهم جوه التذبذب أو على حدّه.
4. **سبق uWebSockets.js مش جاي من Node.** Hono على Node هو الأبطأ في الجدول. السبق جاي من إن الـ API بتاعها رفيع: بتدّي `req` و `res` خام من غير `Request` و `Response` objects.
5. **بالأرقام المطلقة الفرق صغير.** في `json-get`، الـ request بيكلّف حوالي 15 microsecond على Hono مع Bun وحوالي 9 على uWebSockets.js. الفرق 6 microseconds، و query واحدة لقاعدة البيانات بتاخد أضعاف ده.
6. **`Bun.sql` طلع أعلى من postgres.js** بـ 8% لـ 22% في القياس ده. الأرقام دي على حدود التذبذب، فمحتاجة قياس أطول قبل ما تتاخد كحقيقة.

## حدود القياس

- **التذبذب عالي.** الجهاز container مشترك مش سيرفر لوحده. المسافة بين أقل وأعلى مرة وصلت 33% من الـ median في اختبار واحد (Hono على Node في `json-post`)، ومن 5% لـ 29% في الباقي.
- **3 مرات × 8 ثواني بس.** ده قليل. قياس يتبني عليه قرار كبير محتاج مرات أكتر ومدة أطول.
- **الـ load generator على نفس الجهاز.** مع uWebSockets.js في `json-get` كان مستهلك 1.46 من 2 core، فرقم uWebSockets.js ممكن يكون أقل من حقيقته.
- **Process واحد لكل سيرفر،** من غير cluster ولا TLS ولا reverse proxy قدامه.
- **Handlers بسيطة:** من غير validation ولا authentication ولا ORM. كل دول بيزوّدوا شغل الـ JS، فالفرق النسبي بين الـ frameworks بيقل أكتر.
- **PostgreSQL على نفس الجهاز،** يعني latency شبه صفر. ده أحسن حالة لقاعدة البيانات، ومش اللي بيحصل في الإنتاج.
- **إصدارات بعينها.** النتيجة ممكن تتغير مع أي إصدار جديد من أي طرف.
- **ما اتقاسش على VPS حقيقي** ولا بحمل مشروع فعلي.

## طيب الفجوة فين؟

راجعنا كود 45 repo من مشاريعنا (backends و dashboards) بقراءة الكود، من غير تشغيل. اللي طلع:

- **نفس الحاجات اتبنت 8 مرات.** في الـ backends اللي على Hono، كل مشروع كتب من الأول: شكل الـ response، الـ errors، الـ pagination، الـ health check، الـ graceful shutdown، قراءة الـ environment، ومفاتيح الـ API بين الخدمات. من غير ملف مشترك واحد بينهم.
- **الـ contracts اختلفت بين مشاريعنا إحنا:** 9 أشكال للـ response envelope، 5 أسماء لـ pagination params، وحد أقصى للصفحة من 100 لـ 5000. النتيجة 15 تطبيق frontend فيهم 15 API client، كل واحد مكتوب لوحده.
- **تغيير الـ framework ماقفلش الفجوة.** في مشروع على NestJS، اللي هو framework «كامل»، برضه اتكتب باليد: error envelope، pagination، permissions، audit، و settings.
- **الجزء المربوط بالـ framework صغير.** في المكان الوحيد اللي كان فيه كود مشترك فعلاً (4,105 سطر)، 600 سطر بس مربوطين بـ Hono، يعني 14.6%، و 461 مربوطين بـ PostgreSQL و Drizzle. الباقي مايعرفش حاجة عن الـ framework ولا عن قاعدة البيانات.

يعني اللي بياخد الوقت ويعمل الـ bugs مش إن الـ framework بطيء. هو إن نفس الـ 4 آلاف سطر بيتكتبوا تاني بشكل مختلف شوية في كل مشروع.

## القرار

- **مش هنبني HTTP engine ولا framework.** Bun + Hono قريبين من سقف الـ runtime، واللي فوق السقف ده (uWebSockets.js) فرقه بيختفي عند أول query.
- **هنجمّع الكود المتكرر في package واحد:** [&lrm;`@khaymah/backend-kit`](../README.md).
  - الـ core محايد ومايستوردش framework ولا database driver: environment، logging، graceful shutdown، crypto، errors، شكل الـ response، و service-key authentication.
  - لكل framework ولكل قاعدة بيانات adapter في entry point لوحده. الموجود دلوقتي: Hono و PostgreSQL (Drizzle على `pg`).
- **اللي مش في الـ package عن قصد:** تسجيل الدخول، الـ sessions، الصلاحيات، الـ settings، الـ queues، والـ rate limiting. دول بيختلفوا من مشروع لمشروع، فبيفضلوا في المشروع.

## الحالة الحالية

- الإصدار `0.1.0`، بتاريخ &lrm;2026-12-25، برخصة MIT.
- مش على npm. التثبيت من release tag على GitHub، والطريقة في الـ [README](../README.md).
- **مفيش مشروع في الإنتاج معتمد عليه لسه.** الكود مستخرج من package مشترك في مشروع داخلي ومتغطي بـ 145 test، بس الـ package بشكله ده لسه ما اتجرّبش في مشروع حقيقي.
- قبل `1.0.0`، أي إصدار minor ممكن يغيّر الـ API، والـ [CHANGELOG](../CHANGELOG.md) بيذكر كل تغيير.

## امتى القرار ده مايناسبكش

- **خدمة رفيعة وعالية الحجم:** gateway، استقبال webhooks أو events، realtime و WebSockets. هنا uWebSockets.js على Node تستاهل تمنها. والتمن إنك على Node بس، وبـ API خام: سيرفر الاختبار طلع 74 سطر بـ uWebSockets.js مقابل 44 بـ Hono لنفس الـ endpoints.
- **لو قياس حقيقي على سيرفرك** ورّى إن الـ framework واخد جزء كبير من زمن الـ request في endpoint مهم عندك. قياسنا مايثبتش العكس عندك؛ هو بيقول إن ده ماكانش الحال عندنا.

## عيد القياس بنفسك

الكود والـ schema والنتايج الخام في [`Benchmark/`&lrm;](Benchmark/)، ومعاهم خطوات التشغيل. لو شغّلته على جهاز حقيقي وطلعت أرقام مختلفة، افتح issue بالنتيجة.

## المصادر

- [uWebSockets.js](https://github.com/uNetworking/uWebSockets.js)
- [bun-http-framework-benchmark](https://github.com/SaltyAom/bun-http-framework-benchmark)
- [fastify/benchmarks](https://github.com/fastify/benchmarks)
- [Encore.ts: 3x faster than ElysiaJS & Hono](https://dev.to/encore/encorets-3x-faster-than-elysiajs-hono-48hj)
- [Elysia: 2x faster than Encore, 1 year later](https://elysiajs.com/blog/elysia-v-encore)
- [encoredev/ts-benchmarks](https://github.com/encoredev/ts-benchmarks)
- [oha](https://github.com/hatoo/oha)

</div>
