"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RunHealthChecks = void 0;
const RunCheck = async (Name, Check, TimeoutMs) => {
    const StartedAt = Date.now();
    let Timer = null;
    try {
        const Outcome = await Promise.race([
            Promise.resolve().then(() => Check()),
            new Promise((Resolve) => {
                Timer = setTimeout(() => Resolve("TIMEOUT"), TimeoutMs);
            }),
        ]);
        const LatencyMs = Date.now() - StartedAt;
        if (Outcome === "TIMEOUT")
            return { Name, Ok: false, LatencyMs, Error: `Timed out after ${TimeoutMs} ms` };
        return Outcome === false ? { Name, Ok: false, LatencyMs, Error: "Check failed" } : { Name, Ok: true, LatencyMs };
    }
    catch (ErrorInstance) {
        return {
            Name,
            Ok: false,
            LatencyMs: Date.now() - StartedAt,
            Error: ErrorInstance instanceof Error ? ErrorInstance.message : String(ErrorInstance),
        };
    }
    finally {
        if (Timer)
            clearTimeout(Timer);
    }
};
const RunHealthChecks = (Checks, TimeoutMs = 2_000) => Promise.all(Object.entries(Checks).map(([Name, Check]) => RunCheck(Name, Check, TimeoutMs)));
exports.RunHealthChecks = RunHealthChecks;
