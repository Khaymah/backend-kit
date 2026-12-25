import { z } from "zod";
export declare const LOG_LEVELS: readonly ["fatal", "error", "warn", "info", "debug", "trace", "silent"];
export declare const NODE_ENVS: readonly ["development", "test", "production"];
export declare const EmptyToUndefined: (Value: unknown) => unknown;
export declare const ToStringList: (Value: unknown) => string[];
export declare const ZEnvBoolean: (Default?: boolean) => z.ZodPreprocess<z.ZodBoolean, unknown>;
export type TEnvNumberOptions = {
    Min?: number;
    Max?: number;
    Int?: boolean;
};
export declare const ZEnvNumber: (Default: number, Options?: TEnvNumberOptions) => z.ZodPreprocess<z.ZodDefault<z.ZodCoercedNumber<unknown>>, unknown>;
export declare const ZEnvString: (MinLength?: number) => z.ZodPreprocess<z.ZodString, unknown>;
export declare const ZEnvOptionalString: () => z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
export declare const ZEnvUrl: () => z.ZodPreprocess<z.ZodURL, unknown>;
export declare const ZEnvList: () => z.ZodPreprocess<z.ZodArray<z.ZodString>, unknown>;
export declare const ZEnvHexKey: () => z.ZodPreprocess<z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>, unknown>;
export declare const BASE_ENV_SHAPE: {
    NODE_ENV: z.ZodPreprocess<z.ZodDefault<z.ZodEnum<{
        development: "development";
        test: "test";
        production: "production";
    }>>, unknown>;
    PORT: z.ZodPreprocess<z.ZodDefault<z.ZodCoercedNumber<unknown>>, unknown>;
    LOG_LEVEL: z.ZodPreprocess<z.ZodDefault<z.ZodEnum<{
        fatal: "fatal";
        error: "error";
        warn: "warn";
        info: "info";
        debug: "debug";
        trace: "trace";
        silent: "silent";
    }>>, unknown>;
    INSTANCE_ID: z.ZodPreprocess<z.ZodOptional<z.ZodString>, unknown>;
    SHUTDOWN_DRAIN_TIMEOUT_MS: z.ZodPreprocess<z.ZodDefault<z.ZodCoercedNumber<unknown>>, unknown>;
};
export declare class EnvValidationError extends Error {
    readonly Problems: string[];
    constructor(Problems: string[]);
}
export declare const FormatEnvIssues: (Issues: readonly z.core.$ZodIssue[]) => string[];
export declare const LoadEnv: <TSchema extends z.ZodType>(Schema: TSchema, Source?: Record<string, string | undefined>) => z.output<TSchema>;
