"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LoadEnv = exports.FormatEnvIssues = exports.EnvValidationError = exports.BASE_ENV_SHAPE = exports.ZEnvHexKey = exports.ZEnvList = exports.ZEnvUrl = exports.ZEnvOptionalString = exports.ZEnvString = exports.ZEnvNumber = exports.ZEnvBoolean = exports.ToStringList = exports.EmptyToUndefined = exports.NODE_ENVS = exports.LOG_LEVELS = void 0;
const zod_1 = require("zod");
const TRUE_VALUES = new Set(["true", "1", "yes", "on"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off"]);
exports.LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"];
exports.NODE_ENVS = ["development", "test", "production"];
const EmptyToUndefined = (Value) => {
    if (typeof Value !== "string")
        return Value;
    const Trimmed = Value.trim();
    return Trimmed.length === 0 ? undefined : Trimmed;
};
exports.EmptyToUndefined = EmptyToUndefined;
const ToStringList = (Value) => {
    if (Array.isArray(Value))
        return Value.map((Item) => String(Item).trim()).filter((Item) => Item.length > 0);
    if (typeof Value !== "string")
        return [];
    return Value.split(",")
        .map((Item) => Item.trim())
        .filter((Item) => Item.length > 0);
};
exports.ToStringList = ToStringList;
const ZEnvBoolean = (Default = false) => zod_1.z.preprocess((Value) => {
    const Normalized = (0, exports.EmptyToUndefined)(Value);
    if (Normalized === undefined)
        return Default;
    if (typeof Normalized === "boolean")
        return Normalized;
    const Lower = String(Normalized).toLowerCase();
    if (TRUE_VALUES.has(Lower))
        return true;
    if (FALSE_VALUES.has(Lower))
        return false;
    return Normalized;
}, zod_1.z.boolean());
exports.ZEnvBoolean = ZEnvBoolean;
const ZEnvNumber = (Default, Options = {}) => {
    let Schema = zod_1.z.coerce.number();
    if (Options.Int ?? true)
        Schema = Schema.int();
    if (Options.Min !== undefined)
        Schema = Schema.min(Options.Min);
    if (Options.Max !== undefined)
        Schema = Schema.max(Options.Max);
    return zod_1.z.preprocess(exports.EmptyToUndefined, Schema.default(Default));
};
exports.ZEnvNumber = ZEnvNumber;
const ZEnvString = (MinLength = 1) => zod_1.z.preprocess(exports.EmptyToUndefined, zod_1.z.string().min(MinLength));
exports.ZEnvString = ZEnvString;
const ZEnvOptionalString = () => zod_1.z.preprocess(exports.EmptyToUndefined, zod_1.z.string().min(1).optional());
exports.ZEnvOptionalString = ZEnvOptionalString;
const ZEnvUrl = () => zod_1.z.preprocess(exports.EmptyToUndefined, zod_1.z.url());
exports.ZEnvUrl = ZEnvUrl;
const ZEnvList = () => zod_1.z.preprocess(exports.ToStringList, zod_1.z.array(zod_1.z.string()));
exports.ZEnvList = ZEnvList;
const ZEnvHexKey = () => zod_1.z.preprocess(exports.EmptyToUndefined, zod_1.z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, { message: "must be 64 hex characters (32 bytes)" })
    .transform((Value) => Value.toLowerCase()));
exports.ZEnvHexKey = ZEnvHexKey;
exports.BASE_ENV_SHAPE = {
    NODE_ENV: zod_1.z.preprocess(exports.EmptyToUndefined, zod_1.z.enum(exports.NODE_ENVS).default("development")),
    PORT: (0, exports.ZEnvNumber)(3000, { Min: 1, Max: 65_535 }),
    LOG_LEVEL: zod_1.z.preprocess(exports.EmptyToUndefined, zod_1.z.enum(exports.LOG_LEVELS).default("info")),
    INSTANCE_ID: (0, exports.ZEnvOptionalString)(),
    SHUTDOWN_DRAIN_TIMEOUT_MS: (0, exports.ZEnvNumber)(15_000, { Min: 0 }),
};
class EnvValidationError extends Error {
    Problems;
    constructor(Problems) {
        super(`Invalid environment configuration:\n${Problems.map((Problem) => `  - ${Problem}`).join("\n")}`);
        this.name = "EnvValidationError";
        this.Problems = Problems;
    }
}
exports.EnvValidationError = EnvValidationError;
const FormatEnvIssues = (Issues) => Issues.map((Issue) => {
    const Path = Issue.path.map((Segment) => String(Segment)).join(".");
    return `${Path.length > 0 ? Path : "(root)"}: ${Issue.message}`;
});
exports.FormatEnvIssues = FormatEnvIssues;
const LoadEnv = (Schema, Source = process.env) => {
    const Result = Schema.safeParse(Source);
    if (!Result.success) {
        throw new EnvValidationError((0, exports.FormatEnvIssues)(Result.error.issues));
    }
    return Result.data;
};
exports.LoadEnv = LoadEnv;
