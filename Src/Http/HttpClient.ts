import { UpstreamError } from "../Errors/App.Errors.ts";
import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";

const MAX_ERROR_BODY_LENGTH = 4_000;
export const DEFAULT_RETRY_STATUSES: readonly number[] = [408, 429, 500, 502, 503, 504];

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

export const RedactUrl = (Url: string): string => {
  try {
    const Parsed = new URL(Url);
    return `${Parsed.origin}${Parsed.pathname}`;
  } catch {
    return "invalid-url";
  }
};

export const ParseRetryAfterMs = (Value: string | null, Now: number = Date.now()): number | null => {
  if (!Value) return null;
  const Trimmed = Value.trim();
  if (/^\d+(\.\d+)?$/.test(Trimmed)) return Math.max(0, Math.round(Number(Trimmed) * 1000));
  const DateMs = Date.parse(Trimmed);
  return Number.isNaN(DateMs) ? null : Math.max(0, DateMs - Now);
};

const IsRetryableStatus = (Status: number, RetryOn: readonly number[]): boolean => {
  if (!RetryOn.includes(Status)) return false;
  return Status >= 500 || Status === 408 || Status === 429;
};

export const ComputeBackoffMs = (Attempt: number, BaseMs: number, MaxMs: number, Jitter: boolean = true): number => {
  const Raw = Math.min(BaseMs * Math.pow(2, Math.max(0, Attempt - 1)), MaxMs);
  if (!Jitter) return Raw;
  return Math.min(MaxMs, Math.round(Raw * (0.8 + Math.random() * 0.4)));
};

const SleepUnlessAborted = (Ms: number, Signal?: AbortSignal | null): Promise<void> =>
  new Promise((Resolve) => {
    if (Signal?.aborted) return Resolve();
    const Timer = setTimeout(Resolve, Math.max(0, Ms));
    Signal?.addEventListener("abort", () => {
      clearTimeout(Timer);
      Resolve();
    }, { once: true });
  });

const ReadBody = async (ResponseInstance: Response): Promise<string> => {
  try {
    return await ResponseInstance.text();
  } catch {
    return "";
  }
};

export const FetchWithRetry = async (Url: string, Init: RequestInit = {}, Options: TFetchRetryOptions = {}): Promise<THttpResult> => {
  const TimeoutMs = Options.TimeoutMs ?? 10_000;
  const MaxAttempts = Math.max(0, Options.Retries ?? 2) + 1;
  const RetryOn = Options.RetryOn ?? DEFAULT_RETRY_STATUSES;
  const BackoffMs = Options.BackoffMs ?? 250;
  const MaxBackoffMs = Options.MaxBackoffMs ?? 10_000;
  const Logger = Options.Logger ?? NOOP_LOGGER;
  const Target = RedactUrl(Url);
  const CallerSignal = Init.signal ?? null;

  for (let Attempt = 1; ; Attempt++) {
    const IsLast = Attempt >= MaxAttempts;
    const TimeoutSignal = AbortSignal.timeout(TimeoutMs);
    const Signal = CallerSignal ? AbortSignal.any([CallerSignal, TimeoutSignal]) : TimeoutSignal;

    let ResponseInstance: Response;
    let SuccessBody = "";
    try {
      ResponseInstance = await fetch(Url, { ...Init, signal: Signal });
      if (ResponseInstance.status < 400) SuccessBody = await ResponseInstance.text();
    } catch (ErrorInstance: unknown) {
      if (CallerSignal?.aborted) throw ErrorInstance;
      const TimedOut = TimeoutSignal.aborted;
      if (IsLast) {
        throw TimedOut
          ? new UpstreamError(`Upstream timed out after ${TimeoutMs} ms`, "UPSTREAM_TIMEOUT", null, "", Target, Attempt, ErrorInstance)
          : new UpstreamError("Upstream unreachable", "UPSTREAM_UNREACHABLE", null, "", Target, Attempt, ErrorInstance);
      }
      const DelayMs = ComputeBackoffMs(Attempt, BackoffMs, MaxBackoffMs, !Options.NoJitter);
      Logger.Warn("Upstream request failed — retrying", { Target, Attempt, DelayMs, TimedOut });
      await SleepUnlessAborted(DelayMs, CallerSignal);
      if (CallerSignal?.aborted) throw ErrorInstance;
      continue;
    }

    if (ResponseInstance.status < 400) {
      return { Status: ResponseInstance.status, Headers: ResponseInstance.headers, Body: SuccessBody, Attempts: Attempt };
    }

    const Body = (await ReadBody(ResponseInstance)).slice(0, MAX_ERROR_BODY_LENGTH);
    if (IsLast || !IsRetryableStatus(ResponseInstance.status, RetryOn)) {
      throw new UpstreamError(
        `Upstream responded with status ${ResponseInstance.status}`,
        "UPSTREAM_ERROR",
        ResponseInstance.status,
        Body,
        Target,
        Attempt,
      );
    }

    const RetryAfterMs = ParseRetryAfterMs(ResponseInstance.headers.get("Retry-After"));
    const DelayMs = Math.min(
      MaxBackoffMs,
      Math.max(ComputeBackoffMs(Attempt, BackoffMs, MaxBackoffMs, !Options.NoJitter), RetryAfterMs ?? 0),
    );
    Logger.Warn("Upstream returned a retryable status — retrying", { Target, Attempt, Status: ResponseInstance.status, DelayMs });
    await SleepUnlessAborted(DelayMs, CallerSignal);
    if (CallerSignal?.aborted) throw new UpstreamError("Upstream request aborted", "UPSTREAM_ERROR", ResponseInstance.status, Body, Target, Attempt);
  }
};

export const FetchJsonWithRetry = async <T>(
  Url: string,
  Init: RequestInit = {},
  Options: TFetchRetryOptions & { Parse?: (Raw: unknown) => T } = {},
): Promise<T> => {
  const Result = await FetchWithRetry(Url, Init, Options);
  let Decoded: unknown;
  try {
    Decoded = Result.Body.length > 0 ? JSON.parse(Result.Body) : null;
  } catch (ErrorInstance: unknown) {
    throw new UpstreamError("Upstream returned invalid JSON", "UPSTREAM_ERROR", Result.Status, Result.Body.slice(0, MAX_ERROR_BODY_LENGTH), RedactUrl(Url), Result.Attempts, ErrorInstance);
  }
  if (!Options.Parse) return Decoded as T;
  try {
    return Options.Parse(Decoded);
  } catch (ErrorInstance: unknown) {
    throw new UpstreamError("Upstream returned an unexpected body", "UPSTREAM_ERROR", Result.Status, Result.Body.slice(0, MAX_ERROR_BODY_LENGTH), RedactUrl(Url), Result.Attempts, ErrorInstance);
  }
};
