"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InstallSignalHandlers = exports.OnShutdown = exports.DefaultLifecycle = exports.LifecycleManager = exports.SHUTDOWN_ORDER = void 0;
const Logger_ts_1 = require("../Logger/Logger.js");
exports.SHUTDOWN_ORDER = {
    HTTP: 10,
    WORKERS: 20,
    LOCKS: 30,
    CONNECTIONS: 90,
};
const TIMEOUT = Symbol("Timeout");
class LifecycleManager {
    Hooks = [];
    Running = null;
    DrainTimeoutMs = 15_000;
    Log = Logger_ts_1.NOOP_LOGGER;
    InstalledSignals = [];
    OnShutdown(Name, Fn, Order = 50) {
        this.Hooks.push({ Name, Fn, Order });
    }
    get IsShuttingDown() {
        return this.Running !== null;
    }
    RunShutdown(Reason, DrainTimeoutMs) {
        if (!this.Running) {
            this.Running = this.Execute(Reason, DrainTimeoutMs ?? this.DrainTimeoutMs);
        }
        return this.Running;
    }
    async Execute(Reason, BudgetMs) {
        const Deadline = Date.now() + Math.max(0, BudgetMs);
        const Orders = [...new Set(this.Hooks.map((Hook) => Hook.Order))].sort((Left, Right) => Left - Right);
        const Results = [];
        this.Log.Info("Shutdown started", { Reason, Hooks: this.Hooks.length, DrainTimeoutMs: BudgetMs });
        for (const Order of Orders) {
            const Group = this.Hooks.filter((Hook) => Hook.Order === Order);
            const GroupResults = await Promise.all(Group.map((Hook) => this.RunHook(Hook, Deadline)));
            Results.push(...GroupResults);
        }
        const Clean = Results.every((Result) => Result.Status === "ok");
        for (const Result of Results.filter((Entry) => Entry.Status !== "ok")) {
            this.Log.Error("Shutdown hook did not complete", { ...Result });
        }
        this.Log.Info("Shutdown finished", { Reason, Clean });
        return { Reason, Clean, Results };
    }
    async RunHook(Hook, Deadline) {
        const StartedAt = Date.now();
        const Remaining = Deadline - StartedAt;
        if (Remaining <= 0) {
            return { Name: Hook.Name, Order: Hook.Order, Status: "timeout", DurationMs: 0 };
        }
        let Timer = null;
        try {
            const Outcome = await Promise.race([
                Promise.resolve().then(() => Hook.Fn()),
                new Promise((Resolve) => {
                    Timer = setTimeout(() => Resolve(TIMEOUT), Remaining);
                }),
            ]);
            const Status = Outcome === TIMEOUT ? "timeout" : "ok";
            return { Name: Hook.Name, Order: Hook.Order, Status, DurationMs: Date.now() - StartedAt };
        }
        catch (ErrorInstance) {
            return {
                Name: Hook.Name,
                Order: Hook.Order,
                Status: "failed",
                DurationMs: Date.now() - StartedAt,
                Error: ErrorInstance instanceof Error ? ErrorInstance.message : String(ErrorInstance),
            };
        }
        finally {
            if (Timer)
                clearTimeout(Timer);
        }
    }
    InstallSignalHandlers(Options = {}) {
        this.DrainTimeoutMs = Options.DrainTimeoutMs ?? this.DrainTimeoutMs;
        this.Log = Options.Logger ?? this.Log;
        const Exit = Options.Exit ?? ((Code) => process.exit(Code));
        for (const Signal of Options.Signals ?? ["SIGTERM", "SIGINT"]) {
            const Listener = () => {
                if (this.IsShuttingDown) {
                    this.Log.Warn("Shutdown already in progress", { Signal });
                    return;
                }
                void this.RunShutdown(Signal).then((Report) => Exit(Report.Clean ? 0 : 1));
            };
            process.on(Signal, Listener);
            this.InstalledSignals.push({ Signal, Listener });
        }
    }
    UninstallSignalHandlers() {
        for (const Entry of this.InstalledSignals)
            process.off(Entry.Signal, Entry.Listener);
        this.InstalledSignals = [];
    }
}
exports.LifecycleManager = LifecycleManager;
exports.DefaultLifecycle = new LifecycleManager();
const OnShutdown = (Name, Fn, Order = 50) => exports.DefaultLifecycle.OnShutdown(Name, Fn, Order);
exports.OnShutdown = OnShutdown;
const InstallSignalHandlers = (Options = {}) => exports.DefaultLifecycle.InstallSignalHandlers(Options);
exports.InstallSignalHandlers = InstallSignalHandlers;
