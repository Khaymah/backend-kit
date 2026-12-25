import { Hono } from "hono";
import { ERROR_CODES } from "../Errors/Error.Codes.ts";
import { DEFAULT_RETRY_AFTER_SECONDS } from "../Http/Error.Mapper.ts";
import { RunHealthChecks } from "../Http/Health.Checks.ts";
import type { THealthCheck } from "../Http/Health.Checks.ts";
import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";
import { SendError, SendSuccess } from "./Response.ts";

export type THealthRouteOptions = {
  Path?: string;
  TimeoutMs?: number;
  Service?: string;
  Logger?: ILogger;
};

export const CreateHealthRoute = (Checks: Record<string, THealthCheck>, Options: THealthRouteOptions = {}): Hono => {
  const Logger = Options.Logger ?? NOOP_LOGGER;
  const App = new Hono();

  App.get(Options.Path ?? "/health", async (C) => {
    const Results = await RunHealthChecks(Checks, Options.TimeoutMs ?? 2_000);
    const Public = Results.map(({ Name, Ok, LatencyMs }) => ({ Name, Ok, LatencyMs }));
    if (Results.every((Result) => Result.Ok)) {
      return SendSuccess(C, { Status: "ok", Service: Options.Service ?? null, Checks: Public }, "Healthy");
    }
    for (const Result of Results) {
      if (!Result.Ok) Logger.Warn("Health check failed", { Name: Result.Name, LatencyMs: Result.LatencyMs, Error: Result.Error });
    }
    C.header("Retry-After", String(DEFAULT_RETRY_AFTER_SECONDS));
    return SendError(C, 503, ERROR_CODES.SERVICE_UNAVAILABLE, "One or more health checks failed", Public);
  });

  return App;
};
