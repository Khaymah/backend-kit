import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";

export const SHUTDOWN_ORDER = {
  HTTP: 10,
  WORKERS: 20,
  LOCKS: 30,
  CONNECTIONS: 90,
} as const;

export type TShutdownHook = {
  Name: string;
  Fn: () => Promise<void> | void;
  Order: number;
};

export type TShutdownHookResult = {
  Name: string;
  Order: number;
  Status: "ok" | "failed" | "timeout";
  DurationMs: number;
  Error?: string;
};

export type TShutdownReport = {
  Reason: string;
  Clean: boolean;
  Results: TShutdownHookResult[];
};

export type TSignalHandlerOptions = {
  DrainTimeoutMs?: number;
  Logger?: ILogger;
  Signals?: NodeJS.Signals[];
  Exit?: (Code: number) => void;
};

const TIMEOUT = Symbol("Timeout");

export class LifecycleManager {
  private readonly Hooks: TShutdownHook[] = [];
  private Running: Promise<TShutdownReport> | null = null;
  private DrainTimeoutMs = 15_000;
  private Log: ILogger = NOOP_LOGGER;
  private InstalledSignals: Array<{ Signal: NodeJS.Signals; Listener: () => void }> = [];

  OnShutdown(Name: string, Fn: () => Promise<void> | void, Order: number = 50): void {
    this.Hooks.push({ Name, Fn, Order });
  }

  get IsShuttingDown(): boolean {
    return this.Running !== null;
  }

  RunShutdown(Reason: string, DrainTimeoutMs?: number): Promise<TShutdownReport> {
    if (!this.Running) {
      this.Running = this.Execute(Reason, DrainTimeoutMs ?? this.DrainTimeoutMs);
    }
    return this.Running;
  }

  private async Execute(Reason: string, BudgetMs: number): Promise<TShutdownReport> {
    const Deadline = Date.now() + Math.max(0, BudgetMs);
    const Orders = [...new Set(this.Hooks.map((Hook) => Hook.Order))].sort((Left, Right) => Left - Right);
    const Results: TShutdownHookResult[] = [];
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

  private async RunHook(Hook: TShutdownHook, Deadline: number): Promise<TShutdownHookResult> {
    const StartedAt = Date.now();
    const Remaining = Deadline - StartedAt;
    if (Remaining <= 0) {
      return { Name: Hook.Name, Order: Hook.Order, Status: "timeout", DurationMs: 0 };
    }
    let Timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const Outcome = await Promise.race([
        Promise.resolve().then(() => Hook.Fn()),
        new Promise<typeof TIMEOUT>((Resolve) => {
          Timer = setTimeout(() => Resolve(TIMEOUT), Remaining);
        }),
      ]);
      const Status = Outcome === TIMEOUT ? "timeout" : "ok";
      return { Name: Hook.Name, Order: Hook.Order, Status, DurationMs: Date.now() - StartedAt };
    } catch (ErrorInstance: unknown) {
      return {
        Name: Hook.Name,
        Order: Hook.Order,
        Status: "failed",
        DurationMs: Date.now() - StartedAt,
        Error: ErrorInstance instanceof Error ? ErrorInstance.message : String(ErrorInstance),
      };
    } finally {
      if (Timer) clearTimeout(Timer);
    }
  }

  InstallSignalHandlers(Options: TSignalHandlerOptions = {}): void {
    this.DrainTimeoutMs = Options.DrainTimeoutMs ?? this.DrainTimeoutMs;
    this.Log = Options.Logger ?? this.Log;
    const Exit = Options.Exit ?? ((Code: number): void => process.exit(Code));
    for (const Signal of Options.Signals ?? (["SIGTERM", "SIGINT"] as NodeJS.Signals[])) {
      const Listener = (): void => {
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

  UninstallSignalHandlers(): void {
    for (const Entry of this.InstalledSignals) process.off(Entry.Signal, Entry.Listener);
    this.InstalledSignals = [];
  }
}

export const DefaultLifecycle = new LifecycleManager();

export const OnShutdown = (Name: string, Fn: () => Promise<void> | void, Order: number = 50): void =>
  DefaultLifecycle.OnShutdown(Name, Fn, Order);

export const InstallSignalHandlers = (Options: TSignalHandlerOptions = {}): void => DefaultLifecycle.InstallSignalHandlers(Options);
