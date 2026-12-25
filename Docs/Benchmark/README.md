<div dir="rtl">

# كود القياس

[English](README.en.md)

ده الكود اللي طلّع الأرقام في [ليه layer فوق Bun + Hono، مش framework جديد](../Why-A-Layer-Not-A-Framework.md). اقرا حدود القياس هناك قبل ما تعتمد على أي رقم.

## الملفات

| الملف | فيه إيه |
|---|---|
| `app/bun-raw.ts` | `Bun.serve` من غير framework |
| `app/hono.ts` | Hono على Bun |
| `app/elysia.ts` | Elysia على Bun |
| `app/uws.mjs` | uWebSockets.js على Node |
| `app/hono-node.mjs` | Hono على Node بـ &lrm;`@hono/node-server` |
| `schema.sql` | جدول `users` و 10,000 صف |
| `run.py` | بيشغّل كل سيرفر، يحمّل عليه بـ `oha`، ويكتب النتايج |
| `results.json` | النتايج الخام للقياس المنشور: 72 تشغيل وملخصهم |

الخمس سيرفرات بيقدّموا نفس الـ endpoints بنفس الـ queries. ملفّي Bun فيهم كمان &lrm;`/dbn` و &lrm;`/listn`، ودول نفس الـ queries بـ `Bun.sql` بدل postgres.js.

## المتطلبات

- نظام Linux بـ 4 cores على الأقل. الـ script بيثبّت السيرفر على cores 0 و 1 والـ load generator على 2 و 3 بـ `taskset`، وبيقرا استهلاك الـ CPU والذاكرة من &lrm;`/proc`.
- Bun 1.4.5 و Node.js 22.24.0 عشان تعيد نفس القياس، أو الإصدارات اللي عايز تقيسها.
- لغة Python 3.
- قاعدة بيانات PostgreSQL 16.
- [oha](https://github.com/hatoo/oha) 1.17.0 في الـ `PATH`، أو مساره في المتغير `OHA`.
- `git`، لأن uWebSockets.js بتتثبّت من GitHub مش من npm.

## التشغيل

1. اعمل قاعدة بيانات فاضية وحمّل فيها الـ schema:

```bash
createdb bench
```

```bash
psql bench -f schema.sql
```

2. ثبّت الـ dependencies. الإصدارات مثبتة في `app/package.json` على اللي اتقاس:

```bash
cd app && npm install
```

3. شغّل القياس من الفولدر ده، وحط عنوان قاعدة البيانات بتاعتك. لو السيرفر عندك محتاج user و password، ضيفهم في العنوان:

```bash
DATABASE_URL="postgres://127.0.0.1:5432/bench" python3 run.py
```

الـ script بيطبع سطر لكل تشغيل، وفي الآخر الـ median وأقل وأعلى رقم لكل اختبار.

## الإعدادات

| المتغير | الافتراضي | معناه |
|---|---|---|
| `DATABASE_URL` | مطلوب | عنوان قاعدة البيانات اللي فيها جدول `users` |
| `REPS` | `3` | عدد مرات تشغيل كل اختبار |
| `DURATION` | `8s` | مدة القياس في كل مرة |
| `WARMUP` | `2s` | مدة التسخين قبل كل قياس |
| `CONNECTIONS` | `100` | عدد الـ connections المفتوحة |
| `OHA` | `oha` | مسار الـ load generator |
| `RESULTS` | `results.json` | ملف النتايج. غيّره عشان ماتكتبش فوق النتايج المنشورة |

لقياس يتبني عليه قرار، زوّد `REPS` و `DURATION`، وشغّل الـ load generator وقاعدة البيانات على جهاز غير جهاز السيرفر.

## شكل `results.json`

- الـ `runs`: سطر لكل تشغيل فيه `server` و `test` و `rep` و `rps` و `p50_ms` و `p99_ms` و `ok_ratio` (نسبة الردود اللي رجعت 200) و `server_cpu` (عدد الـ cores اللي استهلكها السيرفر) و `other_cores_busy` (انشغال الـ cores بتاعة الـ load generator وقاعدة البيانات).
- الـ `summary`: لكل سيرفر واختبار، الـ median وأقل وأعلى `rps`، والذاكرة قبل الحمل وبعده.

## الفرق عن التشغيل الأصلي

الكود هنا هو اللي اتقاس، بتلات تغييرات مابتأثرش على اللي بيتقاس:

- عنوان قاعدة البيانات ومسار `oha` وملف النتايج بقوا بييجوا من الـ environment.
- uWebSockets.js بقت dependency في `package.json` بدل نسخة محطوطة جنب الكود.
- قيمة الاسم في الـ request body اتغيّرت لقيمة بنفس الطول.

بعد التغييرات دي اتشغّل الـ script مرة قصيرة للتأكد إن الخمس سيرفرات والـ 24 اختبار بيشتغلوا. الأرقام المنشورة من التشغيل الأصلي.

</div>
