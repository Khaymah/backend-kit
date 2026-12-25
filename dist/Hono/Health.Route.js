"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateHealthRoute = void 0;
const hono_1 = require("hono");
const Error_Codes_ts_1 = require("../Errors/Error.Codes.js");
const Error_Mapper_ts_1 = require("../Http/Error.Mapper.js");
const Health_Checks_ts_1 = require("../Http/Health.Checks.js");
const Logger_ts_1 = require("../Logger/Logger.js");
const Response_ts_1 = require("./Response.js");
const CreateHealthRoute = (Checks, Options = {}) => {
    const Logger = Options.Logger ?? Logger_ts_1.NOOP_LOGGER;
    const App = new hono_1.Hono();
    App.get(Options.Path ?? "/health", async (C) => {
        const Results = await (0, Health_Checks_ts_1.RunHealthChecks)(Checks, Options.TimeoutMs ?? 2_000);
        const Public = Results.map(({ Name, Ok, LatencyMs }) => ({ Name, Ok, LatencyMs }));
        if (Results.every((Result) => Result.Ok)) {
            return (0, Response_ts_1.SendSuccess)(C, { Status: "ok", Service: Options.Service ?? null, Checks: Public }, "Healthy");
        }
        for (const Result of Results) {
            if (!Result.Ok)
                Logger.Warn("Health check failed", { Name: Result.Name, LatencyMs: Result.LatencyMs, Error: Result.Error });
        }
        C.header("Retry-After", String(Error_Mapper_ts_1.DEFAULT_RETRY_AFTER_SECONDS));
        return (0, Response_ts_1.SendError)(C, 503, Error_Codes_ts_1.ERROR_CODES.SERVICE_UNAVAILABLE, "One or more health checks failed", Public);
    });
    return App;
};
exports.CreateHealthRoute = CreateHealthRoute;
