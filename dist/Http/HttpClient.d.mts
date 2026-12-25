import type { ILogger } from "../Logger/Logger.mjs";
export declare const DEFAULT_RETRY_STATUSES: readonly number[];
export type TFetchRetryOptions = {
    TimeoutMs?: number;
    Retries?: number;
    RetryOn?: readonly number[];
    BackoffMs?: number;
    MaxBackoffMs?: number;
    NoJitter?: boolean;
    Logger?: ILogger;
};
export type THttpResult = {
    Status: number;
    Headers: Headers;
    Body: string;
    Attempts: number;
};
export declare const RedactUrl: (Url: string) => string;
export declare const ParseRetryAfterMs: (Value: string | null, Now?: number) => number | null;
export declare const ComputeBackoffMs: (Attempt: number, BaseMs: number, MaxMs: number, Jitter?: boolean) => number;
export declare const FetchWithRetry: (Url: string, Init?: RequestInit, Options?: TFetchRetryOptions) => Promise<THttpResult>;
export declare const FetchJsonWithRetry: <T>(Url: string, Init?: RequestInit, Options?: TFetchRetryOptions & {
    Parse?: (Raw: unknown) => T;
}) => Promise<T>;
