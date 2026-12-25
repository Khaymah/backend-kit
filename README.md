<div dir="rtl">

# @khaymah/backend-kit

[English](README.en.md)

أجزاء backend مشتركة: قراءة الـ environment، الـ logging، الـ graceful shutdown، أدوات crypto، أخطاء التطبيق، شكل موحّد لردود الـ HTTP، مصادقة الخدمات بمفتاح (service-key authentication)، adapter لـ Hono، adapter لـ PostgreSQL، وأدوات Redis.

الـ core مابيعتمدش على web framework ولا على database driver. الـ adapters كل واحد entry point لوحده، وله optional peer dependency بتاعته: Hono و PostgreSQL (Drizzle على `pg`). أي framework أو قاعدة بيانات تانية بتاخد entry point خاص بيها لما مشروع يحتاجها.

**الحالة:** `0.1.0`. قبل `1.0.0`، أي إصدار minor ممكن يغيّر الـ API، والـ changelog بيذكر كل تغيير من النوع ده.

**الخلفية:** [ليه layer فوق Bun و Hono، مش framework جديد](https://github.com/Khaymah/backend-kit/blob/main/Docs/Why-A-Layer-Not-A-Framework.md)، ومعاه القياس اللي اتبنى عليه القرار. كود القياس والنتايج الخام في [`Docs/Benchmark`](https://github.com/Khaymah/backend-kit/tree/main/Docs/Benchmark).

## التثبيت

الـ package مش على npm. ثبّت release tag من GitHub؛ الـ commit بتاع الـ tag فيه الـ `dist` الجاهز.

```bash
npm install "git+https://github.com/Khaymah/backend-kit.git#v0.1.0"
```

```bash
bun add "github:Khaymah/backend-kit#v0.1.0"
```

الـ lockfile بتاع npm وبتاع Bun بيسجّل الـ commit اللي الـ tag كان بيشاور عليه، فالتثبيت من الـ lockfile بيجيب نفس الكود حتى لو الـ tag اتحرّك بعد كده. اعمل commit للـ lockfile.

## المتطلبات

- المطلوب Node.js 20.3 أو أحدث، أو Bun.
- المكتبة `zod` 4.3 أو أحدث (peer dependency).
- الـ peer بتاع كل adapter بتستورده، ومفيش حاجة للي مابتستوردوش:

| Entry point | ثبّت معاه |
|---|---|
| &lrm;`/Hono` | `hono` 4.12 أو أحدث، أو 5. Hono 5 منشور كـ ES module بس وهو نفسه محتاج Node.js 22.12؛ معاه &lrm;`/Hono` محتاج Node.js 22.12 أو أحدث، أو Bun. مشروع TypeScript بيطلع CommonJS يقدر يستورد Hono 5 بـ `module: nodenext` (TypeScript 5.8 أو أحدث) أو `module: node20` (TypeScript 5.9 أو أحدث)، ومايقدرش بـ `node16` أو `node18` أو resolution `node10`. مشاريع الـ ES modules مش متأثرة |
| &lrm;`/HonoOpenApi` | `hono`، `hono-openapi` 1.3 أو أحدث، &lrm;`@scalar/hono-api-reference` 0.10 أو 0.11 أو 0.12، و &lrm;`@standard-schema/spec`. محتاج Node.js 22.12 أو أحدث، أو Bun. مع Hono 5 خد &lrm;`@scalar/hono-api-reference` 0.12: خطّي 0.10 و 0.11 بيعلنوا Hono 4 بس، و npm بيرفض يثبّتهم جنب Hono 5 |
| &lrm;`/Postgres` | `drizzle-orm` 0.45 و `pg` 8.20 أو أحدث |
| &lrm;`/Redis`، و `CreateTestRedis` في &lrm;`/Testing` | `ioredis` 5.10 أو أحدث، أو 6 |

بيشتغل من TypeScript ومن JavaScript العادي، بـ `import` وبـ `require`. الاتنين بيحمّلوا نفس الكود المبني، ففحوصات `instanceof` على classes الـ package ده بتفضل صح بين الاتنين.

الـ adapter بيحمّل نسخة CommonJS من الـ peer بتاعه حتى لو تطبيقك محمّل نسخة ES module من نفس الـ package. الـ adapters مابتعتمدش على هوية الـ class بتاعة `hono` أو `drizzle-orm`، والتركيبة دي متجرّبة على Node وعلى Bun مع قاعدة بيانات حقيقية.

## الـ entry points

مفيش root export. استورد الجزء اللي محتاجه:

| Entry point | بيدّيك إيه |
|---|---|
| &lrm;`@khaymah/backend-kit/Env` | أدوات Zod لمتغيرات الـ environment، و `LoadEnv` |
| &lrm;`@khaymah/backend-kit/Logger` | `CreateLogger`، `NOOP_LOGGER`، `ILogger` |
| &lrm;`@khaymah/backend-kit/Lifecycle` | `LifecycleManager`، `OnShutdown`، `InstallSignalHandlers`، `CreateInstanceId` |
| &lrm;`@khaymah/backend-kit/Crypto` | تشفير، HMAC، hashing، مفاتيح API، وتوقيع الـ webhooks |
| &lrm;`@khaymah/backend-kit/Errors` | `AppError` والـ subclasses بتاعته، و `ERROR_CODES` |
| &lrm;`@khaymah/backend-kit/Http` | أجسام الردود، الـ error mapper، تفاصيل الـ validation، الـ request id، الـ health checks، مصادقة الخدمات بمفتاح، الـ schemas، و HTTP client |
| &lrm;`@khaymah/backend-kit/Stores` | `IServiceClientStore`، `CreateServiceClientKey` |
| &lrm;`@khaymah/backend-kit/Hono` | `RequestId`، `CreateErrorHandler`، `NotFoundHandler`، دوال `Send…`&lrm;، `Validate`، `CreateHealthRoute`، `CreateServiceAuth` |
| &lrm;`@khaymah/backend-kit/HonoOpenApi` | `Validate` بيوثّق الـ route كمان، و `MountApiDocs` |
| &lrm;`@khaymah/backend-kit/Postgres` | `CreateDatabase`، `RunMigrations`، `BaseColumns`، جدول الـ service clients والـ store بتاعه، و `CreateTestDatabase` |
| &lrm;`@khaymah/backend-kit/Redis` | `CreateRedisClient`، `DistributedLock` |
| &lrm;`@khaymah/backend-kit/Testing` | `Sleep`، `WaitFor`، `CreateTestRedis` |

## متغيرات الـ environment: Env

```ts
import { z } from "zod";
import { BASE_ENV_SHAPE, LoadEnv, ZEnvBoolean, ZEnvHexKey, ZEnvList, ZEnvUrl } from "@khaymah/backend-kit/Env";

export const Env = LoadEnv(
  z.object({
    ...BASE_ENV_SHAPE,
    DATABASE_URL: ZEnvUrl(),
    ENCRYPTION_KEY: ZEnvHexKey(),
    CORS_ORIGINS: ZEnvList(),
    ENABLE_DOCS: ZEnvBoolean(false),
  }),
);
```

الـ `LoadEnv` بيقرا `process.env` إلا لو بعتّله مصدر تاني، وبيرمي `EnvValidationError` فيه كل المشاكل مرة واحدة. `BASE_ENV_SHAPE` بيغطي `NODE_ENV` و `PORT` و `LOG_LEVEL` و `INSTANCE_ID` و `SHUTDOWN_DRAIN_TIMEOUT_MS`. الـ string الفاضي بيتحسب ناقص.

## الـ logging: Logger

```ts
import { CreateLogger } from "@khaymah/backend-kit/Logger";

const Logger = CreateLogger("Billing", "Server", { Level: "info" });
Logger.Info("Listening", { Port: 3000 });
Logger.Child("Invoices").Warn("Retrying", { Attempt: 2 });
```

الناتج سطر JSON واحد لكل entry، فيه `Level` و `Timestamp` و `Service` و `Module` و `Message` ومفاتيح الـ context بتاعتك. أي `Error` في الـ context بيتكتب بـ `Name` و `Message` و `Stack`، ومعاه `Code` لو موجود، وسلسلة الـ `Cause` لحد 3 مستويات. لو query لقاعدة البيانات فشلت (error شايل `query` و `params`)، الـ statement بيتسجّل وقيم الـ parameters لأ. الشكل المقروء (pretty) بيشتغل لما `NODE_ENV` يبقى `development`، أو لما تبعت `Pretty: true`. الدوال اللي بتعمل log في الـ package ده بتاخد `ILogger` اختياري، ومن غيره بتفضل ساكتة.

## الـ shutdown: Lifecycle

```ts
import { InstallSignalHandlers, OnShutdown, SHUTDOWN_ORDER } from "@khaymah/backend-kit/Lifecycle";

OnShutdown("HttpServer", () => Server.stop(), SHUTDOWN_ORDER.HTTP);
OnShutdown("Database", () => Pool.end(), SHUTDOWN_ORDER.CONNECTIONS);
InstallSignalHandlers({ DrainTimeoutMs: 15_000, Logger });
```

عند `SIGTERM` أو `SIGINT` الـ hooks بتشتغل بترتيب تصاعدي، والـ hooks اللي ليها نفس الترتيب بتشتغل مع بعض، والـ drain كله محدود بـ `DrainTimeoutMs`. الـ process بيخرج بـ `0` لو كل الـ hooks خلصت و `1` غير كده. `CreateInstanceId(Configured)`&lrm; بيرجّع id جديد في كل نداء: القيمة المتحددة (أو اسم الـ host ورقم الـ process) وبعدها لاحقة عشوائية.

## التشفير والتوقيع: Crypto

```ts
import { CreateCipher, GenerateApiKey, HashApiKey, SafeCompare, SignWebhook, VerifyWebhook } from "@khaymah/backend-kit/Crypto";

const Cipher = CreateCipher(Env.ENCRYPTION_KEY);
const Stored = Cipher.Encrypt("value");
const Plain = Cipher.Decrypt(Stored);

const ApiKey = GenerateApiKey("svc");
const Matches = SafeCompare(HashApiKey(Provided), StoredHash);

const Header = SignWebhook(Secret, RawBody);
const Valid = VerifyWebhook([CurrentSecret, PreviousSecret], RawBody, Header);
```

- التشفير AES-256-GCM بـ IV عشوائي لكل قيمة؛ المفتاح 32 byte (64 حرف hex). `Decrypt` بيرمي `DecryptionError` لو المفتاح غلط أو البيانات اتغيّرت. القيمة المشفّرة مش مربوطة بالصف ولا بالـ tenant اللي اتخزنت له: اللي يقدر يكتب في قاعدة البيانات يقدر ينسخها لصف تاني، وهتتفك هناك عادي. غيّر المفتاح قبل ما توصل لـ &lrm;2^32 قيمة مشفّرة بيه بوقت كبير.
- الـ `SafeCompare` بيقارن في وقت ثابت (constant time)، وبيرجّع `false` لو القيمة المتوقعة فاضية.
- الـ `SignWebhook` بيطلّع `t=<unix seconds>,v1=<hmac>`&lrm; محسوب على &lrm;`<timestamp>.<body>`&lrm;. `VerifyWebhook` بيقبل كذا secret (عشان الـ rotation) وبيرفض التوقيعات الأقدم من 300 ثانية إلا لو بعتّ tolerance تانية. `InspectWebhookSignature` بيرجّع سبب الرفض. أي tolerance مش رقم محدود (finite) أكبر من أو يساوي صفر بترمي `RangeError`، عشان إعداد ناقص مايقدرش يلغي فحص انتهاء الصلاحية.
- التوقيع بيغطي الـ timestamp والـ body، ومفيش حاجة تانية. `BuildWebhookHeaders` بيبعت كمان `X-Platform-Event-Id` و `X-Platform-Event-Type`، والاتنين دول مش متوقّعين: المستقبِل يقرا الـ event id والـ type من الـ body الموقّع، ويستخدم الـ headers للتوجيه والـ logs بس.
- مفيش حاجة هنا بتفتكر delivery شافتها قبل كده. أي delivery اتلقطت بتتحقق تاني لحد ما الـ timestamp بتاعها يخرج من نافذة الـ tolerance، فالمستقبِل يخزّن الـ event id اللي في الـ body ويتجاهل أي id اتعامل معاه قبل كده.
- الـ `VerifyMetaSignature` بيفحص header `X-Hub-Signature-256` (`sha256=<hex>`&lrm;).

## الأخطاء: Errors

```ts
import { AuthInvalidError, ConflictError, ERROR_CODES, NotFoundError, RateLimitedError } from "@khaymah/backend-kit/Errors";

throw new NotFoundError("Order not found", [], "ORDER_NOT_FOUND");
throw new ConflictError("Order was changed by someone else", [], ERROR_CODES.EDIT_CONFLICT);
throw new AuthInvalidError();
throw new RateLimitedError("Too many requests", 30);
```

| الـ Class | الـ Status | الـ code الافتراضي |
|---|---|---|
| `BadRequestError` | 400 | `BAD_REQUEST` |
| `ValidationError` | 400 | `VALIDATION_FAILED` |
| `AuthRequiredError` | 401 | `AUTH_REQUIRED` |
| `AuthInvalidError` | 401 | `AUTH_INVALID` |
| `ForbiddenError` | 403 | `FORBIDDEN` |
| `NotFoundError` | 404 | مفيش: ابعت &lrm;`<ENTITY>_NOT_FOUND` |
| `ConflictError` | 409 | `CONFLICT` |
| `RateLimitedError` | 429 | `RATE_LIMITED` |
| `InternalError` | 500 | `INTERNAL_ERROR` |
| `ServiceUnavailableError` | 503 | `SERVICE_UNAVAILABLE` |
| `UpstreamError` | 502، أو 504 للـ timeout | `UPSTREAM_ERROR`، `UPSTREAM_UNREACHABLE`، `UPSTREAM_TIMEOUT` |

أغلب الـ constructors بتاخد &lrm;`(Message, Details, Code)`&lrm;. الاستثناءات: `RateLimitedError(Message, RetryAfterSeconds, Details)`&lrm; و `ServiceUnavailableError(Message, Details, Code, RetryAfterSeconds)`&lrm; و `InternalError(Message, Details)`&lrm;. لو الـ status مالوش class، استخدم `new AppError(Message, StatusCode, Code, Details)`&lrm;، زي `422` لقاعدة business بـ code خاص. الـ codes بصيغة `UPPER_SNAKE`، ثابتة، ومابتتغيرش أساميها.

الـ `UpstreamError` بيرميه الـ HTTP client. الـ `Target` و `Status` و `Body` و `Attempts` بتوعه بيفضلوا على الـ error object ويروحوا للـ log، ومابيبقوش جزء من أي رد.

## الـ HTTP من غير framework: Http

### شكل الرد (Response contract)

```json
{ "Success": true, "Data": { "Id": "0193…" }, "Message": "OK" }
```

```json
{ "Success": true, "Data": [], "Message": "OK", "Meta": { "Page": 1, "Limit": 20, "Total": 137 } }
```

```json
{ "Success": true, "Data": [], "Message": "OK", "Meta": { "Limit": 20, "NextCursor": "…", "HasMore": true } }
```

```json
{
  "Success": false,
  "Error": {
    "Code": "VALIDATION_FAILED",
    "Message": "Validation failed",
    "Details": [{ "Field": "Items.0.Quantity", "Code": "too_big", "Message": "Too big", "Params": { "Max": 50 } }],
    "RequestId": "0193…"
  }
}
```

الـ `Details` دايماً array. تفاصيل الـ validation فيها مسار الـ field و code ورسالة وحدود، ومافيهاش القيمة المبعوتة أبداً. الـ `Field` هو المسار جوه الـ request body، ففي الـ record بيشمل الـ key اللي الـ client بعته.

### بناء الردود

```ts
import { BuildSuccessBody, CreateErrorMapper, ResolveRequestId, ToErrorBody } from "@khaymah/backend-kit/Http";

const MapError = CreateErrorMapper(Logger);

const RequestId = ResolveRequestId(IncomingHeader);
const Ok = BuildSuccessBody(Rows, "OK", { Page: 1, Limit: 20, Total: 137 });

const Mapped = MapError(Thrown, { Method: "GET", Path: "/orders", RequestId });
const Body = ToErrorBody(Mapped);
```

الـ mapper مابيبعتش حاجة. بيرجّع `Status` و `Headers` (`X-Request-Id`، و `Retry-After` مع كل `429` و `503`: القيمة اللي على الـ error نفسه، أو 5 ثواني لو مفيش) وحقول الـ error؛ والـ adapter بتاع الـ framework هو اللي بيكتبهم في الرد.

| القيمة المرمية | النتيجة |
|---|---|
| `AppError` | الـ status والـ code والرسالة والتفاصيل بتوعه. مع `VALIDATION_FAILED`، كل تفصيلة بتتبني من جديد كـ &lrm;`{Field, Code, Message, Params?}`&lrm; والقايمة بحد أقصى 50 |
| `ZodError` | &lrm;`400 VALIDATION_FAILED` بتفصيلة لكل issue |
| أي حاجة تانية | &lrm;`500 INTERNAL_ERROR` برسالة `Internal server error` ومن غير تفاصيل؛ الـ error الأصلي بيروح للـ log بس |

الـ `MapClientStatusError(Status, Message, Request, Logger, Carried)`&lrm; بيغطي الأخطاء اللي الـ framework بيطلّعها بنفسه، زي route مش موجود (&lrm;`404 NOT_FOUND`) أو body أكبر من المسموح (&lrm;`413 PAYLOAD_TOO_LARGE`). الـ `429` بياخد `Retry-After`. الـ `Carried` بيخلّي الـ adapter يعدّي قيم `RetryAfter` و `WwwAuthenticate` اللي لقاها على الـ error بتاع الـ framework. أي status برّه 4xx بيترد عليه بـ &lrm;`500 INTERNAL_ERROR` برسالة ثابتة، والأصلي بيروح للـ log.

الـ `ResolveRequestId` بيحتفظ بالـ id الجاي لو كان من 8 لـ 128 حرف أو رقم أو نقطة أو شرطة أو underscore، وغير كده بيولّد UUID.

### الـ schemas

الموجود: `PaginationQuerySchema` (`Page` الافتراضي 1، `Limit` الافتراضي 20 والحد الأقصى 100)، `CursorQuerySchema`، `SuccessResponseSchema`، `PaginatedResponseSchema`، `CursorPaginatedResponseSchema`، `ErrorResponseSchema`، `FieldErrorSchema`، `UuidSchema`، و `ToOffset`.

### الـ health checks

```ts
import { RunHealthChecks } from "@khaymah/backend-kit/Http";

const Results = await RunHealthChecks({ Postgres: () => Pool.query("select 1").then(() => true), Redis: () => PingRedis(Client) }, 2_000);
```

كل check بينجح إلا لو رجّع `false`، أو رمى error، أو عدّى الـ timeout. كل نتيجة فيها `Name` و `Ok` و `LatencyMs`، ومع الفشل `Error`. الـ `Error` ممكن يكون رسالة خام من الـ driver فيها أسماء hosts و ports: سجّلها في الـ log، وماترجّعهاش إلا من endpoint مش عام.

<a id="service-key-authentication"></a>

### مصادقة الخدمات بمفتاح (Service-key authentication)

```ts
import { CreateServiceAuthenticator } from "@khaymah/backend-kit/Http";

const Authenticate = CreateServiceAuthenticator({ LookupByKeyHash: Store.FindByKeyHash, Logger });
const Client = await Authenticate({ Authorization: Headers.authorization, ApiKey: Headers["x-api-key"] }, ["orders:write"], Path);
```

المفتاح بيتقري من `Authorization: Bearer <key>`&lrm; الأول، وبعده من header مفتاح الـ API. بيتعمله hash بـ SHA-256 قبل البحث، وأول 12 حرف منه بس هم اللي ممكن يتسجّلوا في الـ log. الـ scope الممنوح بيطابق المطلوب لو كان زيه بالظبط، أو &lrm;`*`&lrm;، أو wildcard على namespace زي `orders:*`&lrm;.

- لو الـ request فيه الاتنين headers، قيمة الـ Bearer بس هي اللي بتتفحص. أي proxy بيعدّ أو بينسب الـ requests بـ `X-Api-Key` لازم يقرا نفس الـ header اللي التطبيق بيقراه.
- قايمة scopes مطلوبة فاضية بتقبل أي client نشط: النداء بيعمل authentication ومابيعملش authorization. ماتبنيش القايمة من configuration ممكن ترجع فاضية.
- مفيش حاجة هنا بتحدّ عدد المحاولات. كل مفتاح مجهول شكله سليم بيكلّف lookup واحد وسطر warning واحد، فحط rate limit بالـ IP قدامه: في الـ reverse proxy، أو في middleware بيشتغل قبله.

| الحالة | اللي بيترمي |
|---|---|
| مفيش مفتاح | &lrm;`401 AUTH_REQUIRED`، والتفاصيل &lrm;`[{ Reason: "MISSING_KEY" }]`&lrm; |
| مفتاح بشكل مستحيل يكون مفتاح، أو مجهول | &lrm;`401 AUTH_INVALID`، والتفاصيل &lrm;`[{ Reason: "INVALID_KEY" }]`&lrm; |
| مفتاح client متعطّل | &lrm;`401 AUTH_INVALID`، والتفاصيل &lrm;`[{ Reason: "INACTIVE_KEY" }]`&lrm; |
| scope مطلوب ناقص | &lrm;`403 FORBIDDEN`، والتفاصيل &lrm;`[{ MissingScopes: [...] }]`&lrm; |
| البحث نفسه فشل | &lrm;`503 SERVICE_UNAVAILABLE` |

الدالة دي محايدة ومش مربوطة بـ framework. &lrm;`/Hono` بيلفّها كـ middleware.

### الـ HTTP client

```ts
import { FetchJsonWithRetry } from "@khaymah/backend-kit/Http";

const Rates = await FetchJsonWithRetry(Url, { headers: { Authorization: `Bearer ${Token}` } }, { TimeoutMs: 5_000, Retries: 2, Parse: (Raw) => RatesSchema.parse(Raw) });
```

الافتراضي: timeout 10 ثواني لكل محاولة، محاولتين إعادة، exponential backoff مع jitter، إعادة المحاولة مع `408` و `429` و `500` و `502` و `503` و `504`، والـ `Retry-After` بيتحترم لحد `MaxBackoffMs` (10 ثواني افتراضياً). الفشل بيرمي `UpstreamError`، وده بيشمل status ناجح الـ body بتاعه ماتقراش.

إعادة المحاولة بتتطبق على كل الـ methods، و `POST` منهم. لو الـ request ماينفعش يتنفّذ مرتين، ابعت `Retries: 0` أو ابعت idempotency key.

## واجهات التخزين: Stores

```ts
import { CreateServiceClientKey } from "@khaymah/backend-kit/Stores";
import type { IServiceClientStore } from "@khaymah/backend-kit/Stores";
```

الـ `IServiceClientStore` هو اللي مصادقة الخدمات محتاجاه من قاعدة البيانات: `FindByKeyHash(KeyHash)`&lrm; و `Register(Input)`&lrm;. &lrm;`/Postgres` بينفّذه؛ وأي تنفيذ لقاعدة بيانات تانية محتاج يحقق نفس الـ interface بس. `CreateServiceClientKey(Prefix = "psk")`&lrm; بيرجّع &lrm;`{ Key, KeyHash, KeyPrefix }`&lrm; عشان التنفيذ يخزّنهم: المفتاح بيتعرض لصاحبه مرة واحدة، واللي بيتخزّن هو الـ hash وأول 12 حرف بس.

## الـ adapter بتاع Hono

```ts
import { Hono } from "hono";
import {
  CreateErrorHandler,
  CreateHealthRoute,
  CreateServiceAuth,
  GetServiceClient,
  NotFoundHandler,
  RequestId,
  SendCreated,
  SendPaginated,
  Validate,
} from "@khaymah/backend-kit/Hono";
import type { TServiceAuthEnv } from "@khaymah/backend-kit/Hono";
import { PaginationQuerySchema } from "@khaymah/backend-kit/Http";

const RequireServiceClient = CreateServiceAuth({ LookupByKeyHash: Store.FindByKeyHash, Logger });

const App = new Hono<TServiceAuthEnv>();
App.use("*", RequestId());
App.onError(CreateErrorHandler(Logger));
App.notFound(NotFoundHandler);
App.route("/", CreateHealthRoute({ Postgres: Database.Ping }, { Service: "Orders", Logger }));

App.post("/orders", RequireServiceClient("orders:write"), Validate("json", OrderSchema), async (C) => {
  const Order = await CreateOrder(C.req.valid("json"), GetServiceClient(C).Id);
  return SendCreated(C, Order);
});

App.get("/orders", RequireServiceClient("orders:read"), Validate("query", PaginationQuerySchema), async (C) => {
  const { Page, Limit } = C.req.valid("query");
  const { Rows, Total } = await ListOrders(Page, Limit);
  return SendPaginated(C, Rows, { Page, Limit, Total });
});
```

- الـ `RequestId()`&lrm; بيحدد الـ request id مرة واحدة، بيتيحه عن طريق `GetRequestId(C)`&lrm;، وبيحط `X-Request-Id` على كل رد. ردود الأخطاء بتاخد id والـ header حتى من غيره. وبيلفّ أي قيمة مرمية مش `Error` جوه `Error`، عشان الـ error handler يرد عليها؛ Hono لوحده مابيبعتش قيمة زي دي لـ `onError`.
- الـ `CreateErrorHandler(Logger)`&lrm; بيرد على كل `Error` مرمي بشكل الخطأ الموحّد: `AppError`، و `ZodError`، و `HTTPException` بتاع Hono، وأي error تاني. مع `HTTPException`: الـ 4xx بيحتفظ بالـ status والرسالة، و `Retry-After` و `WWW-Authenticate` اللي على رد الـ exception بيفضلوا، و `429` من غير hint بياخد `Retry-After: 5`، وأي status تاني بيبقى &lrm;`500 INTERNAL_ERROR`.
- الـ `NotFoundHandler` بيرد على الـ route المجهول بـ &lrm;`404 NOT_FOUND` والرسالة `Route not found`. المسار المطلوب مابيتكررش في الـ body.
- دوال الإرسال: `SendSuccess(C, Data, Message?, Status?, Meta?)`&lrm;، `SendCreated`، `SendAccepted`، `SendPaginated(C, Items, Meta, Message?)`&lrm;، `SendCursorPaginated`، `SendNoContent`، و `SendError(C, Status, Code, Message, Details?)`&lrm;.
- الـ `Validate(Target, Schema)`&lrm; بيفحص `json` أو `query` أو `param` أو `header` أو `cookie` أو `form` على zod schema، وبيسلّم القيمة بعد الـ parse لـ `C.req.valid(Target)`&lrm;. الـ input الغلط بيرجّع &lrm;`400 VALIDATION_FAILED` بالرسالة `Invalid request <target>`&lrm;؛ والـ body اللي مش JSON بيرجّع &lrm;`400 BAD_REQUEST`. الـ schema ممكن يكون فيه فحوصات asynchronous.
- الـ `CreateHealthRoute(Checks, { Path, TimeoutMs, Service, Logger })`&lrm; بيقدّم `GET /health`. لو كل الـ checks نجحت بيرجّع `200` ومعاه &lrm;`{ Status: "ok", Service, Checks: [{ Name, Ok, LatencyMs }] }`&lrm;. أي فشل بيرجّع &lrm;`503 SERVICE_UNAVAILABLE` مع `Retry-After` ونفس القايمة كتفاصيل؛ نص الفشل بيروح للـ log مش للرد. الـ route من غير authentication وبيشغّل كل الـ checks مع كل request: خلّيه برّه الشبكة العامة، أو ركّبه ورا middleware بتاعك.
- الـ `CreateServiceAuth(Options)`&lrm; بيرجّع `RequireServiceClient(...Scopes)`&lrm;. بيقرا `Authorization: Bearer <key>`&lrm; أو `X-Api-Key`، بيطبّق القواعد اللي في [مصادقة الخدمات بمفتاح](#service-key-authentication)، وبيخزّن الـ client عشان `GetServiceClient(C)`&lrm;.

## توثيق الـ API: HonoOpenApi

```ts
import { describeRoute } from "hono-openapi";
import { MountApiDocs, SERVICE_KEY_SECURITY, Validate } from "@khaymah/backend-kit/HonoOpenApi";

App.post("/orders", describeRoute({ summary: "Create an order", security: SERVICE_KEY_SECURITY }), Validate("json", OrderSchema), Handler);

MountApiDocs(App, { Title: "Orders", Version: "1.0.0", ServerUrls: ["https://api.example.com"] });
```

الـ `Validate` ده بيتصرف زي اللي في &lrm;`/Hono`، وبيضيف الـ schema لمستند الـ OpenAPI كمان؛ وبيقبل أي Standard Schema. `MountApiDocs` بيقدّم المستند على &lrm;`/openapi.json` وصفحة reference على &lrm;`/docs` (`SpecPath` و `DocsPath`)، ومعلن فيهم الـ security schemes الاتنين بتوع مفتاح الخدمة. ناديه بعد تسجيل الـ routes وقبل أول request. في تطبيق معمول بـ `basePath`، المسارين بيتقدّموا تحت الـ base path والصفحة بتشاور على المستند هناك.

ده entry point لوحده لأن الـ package بتاع صفحة الـ reference هو ES module محتاج Node.js 22؛ &lrm;`/Hono` لوحده بيشتغل من Node.js 20.3.

## الـ adapter بتاع PostgreSQL: Postgres

```ts
import { pgTable, varchar } from "drizzle-orm/pg-core";
import { BaseColumns, CreateDatabase, CreateServiceClientStore, CreateServiceClientsTable, RunMigrations } from "@khaymah/backend-kit/Postgres";

export const ServiceClients = CreateServiceClientsTable();
export const Orders = pgTable("Orders", { ...BaseColumns, Number: varchar("Number", { length: 32 }).notNull() });

const Database = CreateDatabase(Env.DATABASE_URL, { Schema: { ServiceClients, Orders }, ApplicationName: "orders", Logger });
await RunMigrations(Database.Db, "./Migrations");

const Store = CreateServiceClientStore(Database.Db, ServiceClients, { Logger });
const { Key } = await Store.Register({ Name: "Storefront", Slug: "storefront", Scopes: ["orders:*"] });

OnShutdown("Database", Database.Close, SHUTDOWN_ORDER.CONNECTIONS);
```

- الـ `CreateDatabase(Url, Options)`&lrm; بيرجّع &lrm;`{ Db, Pool, Close, Ping }`&lrm;: قاعدة Drizzle على `pg` pool. `Ping` بيرجّع `false` لما قاعدة البيانات ماتردّش وبيكتب السبب في الـ `Logger`. الافتراضي: 10 connections، 5 ثواني connect timeout، 30 ثانية idle timeout. الـ TLS بيحدده `pg` من `sslmode` اللي في الـ URL، والـ package ده مابيضيفش عليه حاجة. مع `pg` 8: `require` و `prefer` و `verify-ca` و `verify-full` كلهم بيشفّروا وبيتحققوا من شهادة السيرفر، و `no-verify` بيشفّر من غير تحقق، و `disable` أو غياب `sslmode` بيتصل من غير TLS.
- الـ `BaseColumns` هي `Id` (UUID v7 بيولّده التطبيق، فالـ ids بتترتب بوقت الإنشاء)، و `CreatedAt` و `UpdatedAt` (`timestamptz`؛ والـ `UpdatedAt` بيحدّثه Drizzle مع كل update)، و `IsDeleted`. `NewId()`&lrm; بيرجّع نفس نوع الـ id.
- الـ `CreateServiceClientsTable(TableName = "ServiceClients")`&lrm; تعريف جدول مش migration: ضيفه للـ schema بتاعك وسيب أداة الـ migrations تولّد الجدول.
- الـ `CreateServiceClientStore(Db, Table, { TouchIntervalMs, Logger })`&lrm; بينفّذ `IServiceClientStore`. `Register` بيرجّع المفتاح مرة واحدة. `FindByKeyHash` بيتخطى الصفوف المحذوفة soft delete، بيرجّع الـ client المتعطّل كـ inactive، وبيحدّث `LastUsedAt` في الخلفية مرة واحدة على الأكثر كل `TouchIntervalMs` (60 ثانية؛ و `0` بيقفلها) لكل client في كل process.
- الـ `CreateTestDatabase(Name, { MigrationsFolder, Extensions, Schema })`&lrm; للاختبارات بس: بيمسح أي قاعدة بالاسم ده على `TEST_DATABASE_URL_BASE` (الافتراضي `postgresql://postgres:postgres@localhost:5432`)، يعملها من جديد، يشغّل الـ migrations، ويرجّع نفس الـ handle ومعاه `Reset()`&lrm; (بيفضّي كل جدول في `public`) و `Drop()`&lrm;.

## أدوات Redis

```ts
import { CloseRedis, CreateRedisClient, DistributedLock } from "@khaymah/backend-kit/Redis";

const Client = CreateRedisClient({ Url: Env.REDIS_URL, KeyPrefix: "billing:", Logger });
const Lock = new DistributedLock({ Client, Logger });

await Lock.WithLock(`invoice:${Id}`, { TtlMs: 10_000, WaitMs: 2_000 }, async (Handle) => {
  await Lock.GuardedSetEx(Handle, `invoice:${Id}:state`, 60, "closed");
});

await CloseRedis(Client);
```

الـ `WithLock` بيرمي `LockTimeoutError` لو الـ lock ماتاخدش خلال `WaitMs`، بيفضل يمدّ الـ lock طول ما الـ callback شغال، وبيفكّه بعد كده. `GuardedSetEx` بيكتب بس طول ما الـ lock لسه معاه، وغير كده بيرمي `LockLostError`. `Handle.Fence` رقم بيزيد بس، للكتابات اللي لازم ترفض holder قديم.

## أدوات الاختبار: Testing

```ts
import { CreateTestRedis, WaitFor } from "@khaymah/backend-kit/Testing";

const Redis = await CreateTestRedis(3);
await WaitFor(() => Processed === 2, 2_000);
await Redis.Flush();
await Redis.Close();
```

الـ `CreateTestRedis` بيتصل بـ `TEST_REDIS_URL` (الافتراضي `redis://127.0.0.1:6379`) على رقم الـ database اللي بتبعته (من 0 لـ 15).

## التطوير

```bash
bun install
```

```bash
bun run typecheck
```

```bash
bun run check:core
```

```bash
bun run test
```

```bash
bun run build
```

```bash
bun run smoke
```

```bash
bun run smoke:consumer
```

```bash
bun run smoke:postgres
```

- الاختبارات بتشتغل على Bun. الـ integration tests محتاجة Redis على `TEST_REDIS_URL` وسيرفر PostgreSQL على `TEST_DATABASE_URL_BASE` الـ role بتاعه يقدر يعمل databases؛ `bun run test:unit` مش محتاج الاتنين.
- فولدر `Tests/Suites` فيه suite-ين معمولين يتشغّلوا على كل adapter: `Contract.Suite` (الـ HTTP contract، وبيتشغّل على Hono دلوقتي) و `Store.Suite` (الـ service client store، وبيتشغّل على PostgreSQL دلوقتي). أي adapter جديد بيبقى خلص لما الـ suite المقابل ينجح عليه.
- الـ `build` بيحوّل `Src` لـ `dist` كـ CommonJS، بيضيف ملف دخول ESM لكل entry point، وبيكتب نسخة ESM من كل ملف declarations عشان مشروع بـ `nodenext` يحلّ types الـ peers بنفس طريقة الكود بتاعه.
- الـ `smoke` بيحمّل كل entry point من `dist` بـ `require` وبـ `import`، بيتأكد إنهم بيطلّعوا نفس الـ objects، وبيشغّل الـ Hono adapter من الاتنين.
- الـ `smoke:consumer` بيعمل pack للـ package، يثبّته مع الـ peers في فولدر فاضي، يعيد الـ smoke test هناك، ويعمل type-check لملف consumer مع الـ declarations بتاعة الـ package تحت 6 إعدادات module في TypeScript. &lrm;`--peers "hono@^5,@scalar/hono-api-reference@^0.12.0"`&lrm; بيعيده بإصدارات تانية من الـ peers؛ والـ CI بيعمل كده مع Hono 5.
- الـ `smoke:postgres` بيحمّل الـ package المبني كـ ES module، جنب `drizzle-orm` و `hono` بتوع التطبيق نفسه، وبيشغّل queries على قاعدة بيانات حقيقية. محتاج `TEST_DATABASE_URL_BASE`.
- الـ `check:core` بيفشل لو فولدر من الـ core (`Env`، `Logger`، `Lifecycle`، `Crypto`، `Errors`، `Http`، `Stores`) استورد حاجة غير `node:`&lrm; modules أو `zod` أو `pino` أو `pino-pretty`، أو لو adapter استورد package غير الـ peer بتاعه.

## الإصدارات

أي push على `main` بيغيّر `version` في `package.json` بيشغّل الـ Release workflow. الإصدار اللي الـ tag بتاعه موجود بيتخطى، والـ workflow بيطلّع من `main` بس.

1. بيشغّل الفحوصات.
2. الـ job الأول، بـ token للقراءة بس، بيبني `dist`، يعمل الـ tag `v<version>`&lrm; على commit شايل الـ build، ويثبّت الـ commit ده كـ dependency.
3. الـ job التاني، اللي مابيثبّتش أي حاجة، بيفحص الـ tag commit ويرفعه. الـ tag لازم يكون commit واحد فوق الـ commit المنشور، وفيه بس `dist` (ملفات عادية بس)، و `README.md` و `README.en.md` و `CHANGELOG.md` و `LICENSE` زي ما هم في الـ commit المنشور، و `package.json` من غير `scripts` و `devDependencies`.
4. بيثبّت الـ tag المرفوع من GitHub بـ npm وبـ Bun قبل ما يعلن النجاح.

## تنظيم الـ source

- فولدر لكل entry point تحت `Src`، وكل واحد فيه `Index.ts`.
- الـ relative imports بتتكتب بامتداد &lrm;`.ts`؛ والـ build بيعيد كتابتها.
- فولدرات الـ core مابتستوردش framework ولا driver أبداً. أي حاجة بتعمل كده بتعيش في entry point لوحدها، والـ dependency بتاعتها معلنة كـ optional peer.
- الـ adapter مابيفحصش objects بتاعة peer بـ `instanceof` أبداً: التطبيق ممكن يكون محمّل build تاني من نفس الـ package.

## الرخصة

الرخصة MIT. شوف [LICENSE](LICENSE).

</div>
