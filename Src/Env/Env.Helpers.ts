import { z } from "zod";

const TRUE_VALUES = new Set(["true", "1", "yes", "on"]);
const FALSE_VALUES = new Set(["false", "0", "no", "off"]);

export const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

export const NODE_ENVS = ["development", "test", "production"] as const;

export const EmptyToUndefined = (Value: unknown): unknown => {
  if (typeof Value !== "string") return Value;
  const Trimmed = Value.trim();
  return Trimmed.length === 0 ? undefined : Trimmed;
};

export const ToStringList = (Value: unknown): string[] => {
  if (Array.isArray(Value)) return Value.map((Item) => String(Item).trim()).filter((Item) => Item.length > 0);
  if (typeof Value !== "string") return [];
  return Value.split(",")
    .map((Item) => Item.trim())
    .filter((Item) => Item.length > 0);
};

export const ZEnvBoolean = (Default: boolean = false) =>
  z.preprocess((Value: unknown): unknown => {
    const Normalized = EmptyToUndefined(Value);
    if (Normalized === undefined) return Default;
    if (typeof Normalized === "boolean") return Normalized;
    const Lower = String(Normalized).toLowerCase();
    if (TRUE_VALUES.has(Lower)) return true;
    if (FALSE_VALUES.has(Lower)) return false;
    return Normalized;
  }, z.boolean());

export type TEnvNumberOptions = {
  Min?: number;
  Max?: number;
  Int?: boolean;
};

export const ZEnvNumber = (Default: number, Options: TEnvNumberOptions = {}) => {
  let Schema = z.coerce.number();
  if (Options.Int ?? true) Schema = Schema.int();
  if (Options.Min !== undefined) Schema = Schema.min(Options.Min);
  if (Options.Max !== undefined) Schema = Schema.max(Options.Max);
  return z.preprocess(EmptyToUndefined, Schema.default(Default));
};

export const ZEnvString = (MinLength: number = 1) => z.preprocess(EmptyToUndefined, z.string().min(MinLength));

export const ZEnvOptionalString = () => z.preprocess(EmptyToUndefined, z.string().min(1).optional());

export const ZEnvUrl = () => z.preprocess(EmptyToUndefined, z.url());

export const ZEnvList = () => z.preprocess(ToStringList, z.array(z.string()));

export const ZEnvHexKey = () =>
  z.preprocess(
    EmptyToUndefined,
    z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/, { message: "must be 64 hex characters (32 bytes)" })
      .transform((Value) => Value.toLowerCase()),
  );

export const BASE_ENV_SHAPE = {
  NODE_ENV: z.preprocess(EmptyToUndefined, z.enum(NODE_ENVS).default("development")),
  PORT: ZEnvNumber(3000, { Min: 1, Max: 65_535 }),
  LOG_LEVEL: z.preprocess(EmptyToUndefined, z.enum(LOG_LEVELS).default("info")),
  INSTANCE_ID: ZEnvOptionalString(),
  SHUTDOWN_DRAIN_TIMEOUT_MS: ZEnvNumber(15_000, { Min: 0 }),
};

export class EnvValidationError extends Error {
  readonly Problems: string[];

  constructor(Problems: string[]) {
    super(`Invalid environment configuration:\n${Problems.map((Problem) => `  - ${Problem}`).join("\n")}`);
    this.name = "EnvValidationError";
    this.Problems = Problems;
  }
}

export const FormatEnvIssues = (Issues: readonly z.core.$ZodIssue[]): string[] =>
  Issues.map((Issue) => {
    const Path = Issue.path.map((Segment) => String(Segment)).join(".");
    return `${Path.length > 0 ? Path : "(root)"}: ${Issue.message}`;
  });

export const LoadEnv = <TSchema extends z.ZodType>(
  Schema: TSchema,
  Source: Record<string, string | undefined> = process.env,
): z.output<TSchema> => {
  const Result = Schema.safeParse(Source);
  if (!Result.success) {
    throw new EnvValidationError(FormatEnvIssues(Result.error.issues));
  }
  return Result.data;
};
