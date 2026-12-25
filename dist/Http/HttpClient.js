"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FetchJsonWithRetry = exports.FetchWithRetry = exports.ComputeBackoffMs = exports.ParseRetryAfterMs = exports.RedactUrl = exports.DEFAULT_RETRY_STATUSES = void 0;
const App_Errors_ts_1 = require("../Errors/App.Errors.js");
const Logger_ts_1 = require("../Logger/Logger.js");
const MAX_ERROR_BODY_LENGTH = 4_000;
exports.DEFAULT_RETRY_STATUSES = [408, 429, 500, 502, 503, 504];
const RedactUrl = (Url) => {
    try {
        const Parsed = new URL(Url);
        return `${Parsed.origin}${Parsed.pathname}`;
    }
    catch {
        return "invalid-url";
    }
};
exports.RedactUrl = RedactUrl;
const ParseRetryAfterMs = (Value, Now = Date.now()) => {
    if (!Value)
        return null;
    const Trimmed = Value.trim();
    if (/^\d+(\.\d+)?$/.test(Trimmed))
        return Math.max(0, Math.round(Number(Trimmed) * 1000));
    const DateMs = Date.parse(Trimmed);
    return Number.isNaN(DateMs) ? null : Math.max(0, DateMs - Now);
};
exports.ParseRetryAfterMs = ParseRetryAfterMs;
const IsRetryableStatus = (Status, RetryOn) => {
    if (!RetryOn.includes(Status))
        return false;
    return Status >= 500 || Status === 408 || Status === 429;
};
const ComputeBackoffMs = (Attempt, BaseMs, MaxMs, Jitter = true) => {
    const Raw = Math.min(BaseMs * Math.pow(2, Math.max(0, Attempt - 1)), MaxMs);
    if (!Jitter)
        return Raw;
    return Math.min(MaxMs, Math.round(Raw * (0.8 + Math.random() * 0.4)));
};
exports.ComputeBackoffMs = ComputeBackoffMs;
const SleepUnlessAborted = (Ms, Signal) => new Promise((Resolve) => {
    if (Signal?.aborted)
        return Resolve();
    const Timer = setTimeout(Resolve, Math.max(0, Ms));
    Signal?.addEventListener("abort", () => {
        clearTimeout(Timer);
        Resolve();
    }, { once: true });
});
const ReadBody = async (ResponseInstance) => {
    try {
        return await ResponseInstance.text();
    }
    catch {
        return "";
    }
};
const FetchWithRetry = async (Url, Init = {}, Options = {}) => {
    const TimeoutMs = Options.TimeoutMs ?? 10_000;
    const MaxAttempts = Math.max(0, Options.Retries ?? 2) + 1;
    const RetryOn = Options.RetryOn ?? exports.DEFAULT_RETRY_STATUSES;
    const BackoffMs = Options.BackoffMs ?? 250;
    const MaxBackoffMs = Options.MaxBackoffMs ?? 10_000;
    const Logger = Options.Logger ?? Logger_ts_1.NOOP_LOGGER;
    const Target = (0, exports.RedactUrl)(Url);
    const CallerSignal = Init.signal ?? null;
    for (let Attempt = 1;; Attempt++) {
        const IsLast = Attempt >= MaxAttempts;
        const TimeoutSignal = AbortSignal.timeout(TimeoutMs);
        const Signal = CallerSignal ? AbortSignal.any([CallerSignal, TimeoutSignal]) : TimeoutSignal;
        let ResponseInstance;
        let SuccessBody = "";
        try {
            ResponseInstance = await fetch(Url, { ...Init, signal: Signal });
            if (ResponseInstance.status < 400)
                SuccessBody = await ResponseInstance.text();
        }
        catch (ErrorInstance) {
            if (CallerSignal?.aborted)
                throw ErrorInstance;
            const TimedOut = TimeoutSignal.aborted;
            if (IsLast) {
                throw TimedOut
                    ? new App_Errors_ts_1.UpstreamError(`Upstream timed out after ${TimeoutMs} ms`, "UPSTREAM_TIMEOUT", null, "", Target, Attempt, ErrorInstance)
                    : new App_Errors_ts_1.UpstreamError("Upstream unreachable", "UPSTREAM_UNREACHABLE", null, "", Target, Attempt, ErrorInstance);
            }
            const DelayMs = (0, exports.ComputeBackoffMs)(Attempt, BackoffMs, MaxBackoffMs, !Options.NoJitter);
            Logger.Warn("Upstream request failed — retrying", { Target, Attempt, DelayMs, TimedOut });
            await SleepUnlessAborted(DelayMs, CallerSignal);
            if (CallerSignal?.aborted)
                throw ErrorInstance;
            continue;
        }
        if (ResponseInstance.status < 400) {
            return { Status: ResponseInstance.status, Headers: ResponseInstance.headers, Body: SuccessBody, Attempts: Attempt };
        }
        const Body = (await ReadBody(ResponseInstance)).slice(0, MAX_ERROR_BODY_LENGTH);
        if (IsLast || !IsRetryableStatus(ResponseInstance.status, RetryOn)) {
            throw new App_Errors_ts_1.UpstreamError(`Upstream responded with status ${ResponseInstance.status}`, "UPSTREAM_ERROR", ResponseInstance.status, Body, Target, Attempt);
        }
        const RetryAfterMs = (0, exports.ParseRetryAfterMs)(ResponseInstance.headers.get("Retry-After"));
        const DelayMs = Math.min(MaxBackoffMs, Math.max((0, exports.ComputeBackoffMs)(Attempt, BackoffMs, MaxBackoffMs, !Options.NoJitter), RetryAfterMs ?? 0));
        Logger.Warn("Upstream returned a retryable status — retrying", { Target, Attempt, Status: ResponseInstance.status, DelayMs });
        await SleepUnlessAborted(DelayMs, CallerSignal);
        if (CallerSignal?.aborted)
            throw new App_Errors_ts_1.UpstreamError("Upstream request aborted", "UPSTREAM_ERROR", ResponseInstance.status, Body, Target, Attempt);
    }
};
exports.FetchWithRetry = FetchWithRetry;
const FetchJsonWithRetry = async (Url, Init = {}, Options = {}) => {
    const Result = await (0, exports.FetchWithRetry)(Url, Init, Options);
    let Decoded;
    try {
        Decoded = Result.Body.length > 0 ? JSON.parse(Result.Body) : null;
    }
    catch (ErrorInstance) {
        throw new App_Errors_ts_1.UpstreamError("Upstream returned invalid JSON", "UPSTREAM_ERROR", Result.Status, Result.Body.slice(0, MAX_ERROR_BODY_LENGTH), (0, exports.RedactUrl)(Url), Result.Attempts, ErrorInstance);
    }
    if (!Options.Parse)
        return Decoded;
    try {
        return Options.Parse(Decoded);
    }
    catch (ErrorInstance) {
        throw new App_Errors_ts_1.UpstreamError("Upstream returned an unexpected body", "UPSTREAM_ERROR", Result.Status, Result.Body.slice(0, MAX_ERROR_BODY_LENGTH), (0, exports.RedactUrl)(Url), Result.Attempts, ErrorInstance);
    }
};
exports.FetchJsonWithRetry = FetchJsonWithRetry;
