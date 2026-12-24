import { afterEach, describe, expect, it } from "bun:test";
import { CreateInstanceId, LifecycleManager, SHUTDOWN_ORDER } from "../../Src/Lifecycle/Index.ts";

const Sleep = (Ms: number): Promise<void> => new Promise((Resolve) => setTimeout(Resolve, Ms));

describe("LifecycleManager", () => {
  const Managers: LifecycleManager[] = [];
  afterEach(() => {
    for (const Manager of Managers.splice(0)) Manager.UninstallSignalHandlers();
  });

  it("runs hooks by ascending order, same-order hooks concurrently, exactly once", async () => {
    const Manager = new LifecycleManager();
    const Events: string[] = [];
    Manager.OnShutdown("Connections", () => {
      Events.push("connections");
    }, SHUTDOWN_ORDER.CONNECTIONS);
    Manager.OnShutdown("QueueA", async () => {
      Events.push("queue-a:start");
      await Sleep(30);
      Events.push("queue-a:end");
    }, SHUTDOWN_ORDER.WORKERS);
    Manager.OnShutdown("QueueB", async () => {
      Events.push("queue-b:start");
      await Sleep(10);
      Events.push("queue-b:end");
    }, SHUTDOWN_ORDER.WORKERS);
    Manager.OnShutdown("Http", () => {
      Events.push("http");
    }, SHUTDOWN_ORDER.HTTP);

    const First = Manager.RunShutdown("test", 1_000);
    const Second = Manager.RunShutdown("again", 1_000);
    expect(Second).toBe(First);
    const Report = await First;

    expect(Events).toEqual(["http", "queue-a:start", "queue-b:start", "queue-b:end", "queue-a:end", "connections"]);
    expect(Report.Clean).toBe(true);
    expect(Report.Reason).toBe("test");
    expect(Report.Results.map((Result) => Result.Name)).toEqual(["Http", "QueueA", "QueueB", "Connections"]);
    expect(Manager.IsShuttingDown).toBe(true);
  });

  it("bounds the drain: a hanging hook times out, a failing hook is reported, later hooks still run", async () => {
    const Manager = new LifecycleManager();
    const Ran: string[] = [];
    Manager.OnShutdown("Fails", () => {
      throw new Error("close failed");
    }, 1);
    Manager.OnShutdown("Hangs", () => new Promise<void>(() => undefined), 2);
    Manager.OnShutdown("AfterBudget", () => {
      Ran.push("after");
    }, 3);

    const StartedAt = Date.now();
    const Report = await Manager.RunShutdown("test", 100);
    expect(Date.now() - StartedAt).toBeLessThan(500);
    expect(Report.Clean).toBe(false);
    expect(Report.Results.map((Result) => [Result.Name, Result.Status])).toEqual([
      ["Fails", "failed"],
      ["Hangs", "timeout"],
      ["AfterBudget", "timeout"],
    ]);
    expect(Report.Results[0].Error).toBe("close failed");
    expect(Ran).toEqual([]);
  });

  it("signal handlers run the hooks once and exit with 0 (clean) or 1 (unclean)", async () => {
    const Clean = new LifecycleManager();
    Managers.push(Clean);
    const ExitCodes: number[] = [];
    let Calls = 0;
    Clean.OnShutdown("Hook", () => {
      Calls += 1;
    });
    Clean.InstallSignalHandlers({ DrainTimeoutMs: 500, Signals: ["SIGUSR2"], Exit: (Code) => ExitCodes.push(Code) });
    process.emit("SIGUSR2", "SIGUSR2");
    process.emit("SIGUSR2", "SIGUSR2");
    await Sleep(30);
    expect(Calls).toBe(1);
    expect(ExitCodes).toEqual([0]);
    Clean.UninstallSignalHandlers();

    const Unclean = new LifecycleManager();
    Managers.push(Unclean);
    Unclean.OnShutdown("Broken", () => {
      throw new Error("nope");
    });
    Unclean.InstallSignalHandlers({ DrainTimeoutMs: 500, Signals: ["SIGUSR2"], Exit: (Code) => ExitCodes.push(Code) });
    process.emit("SIGUSR2", "SIGUSR2");
    await Sleep(30);
    expect(ExitCodes).toEqual([0, 1]);
  });
});

describe("CreateInstanceId", () => {
  it("is unique per call and keeps a configured id as prefix", () => {
    expect(CreateInstanceId()).not.toBe(CreateInstanceId());
    expect(CreateInstanceId("gateway-1")).toMatch(/^gateway-1:[0-9a-f]{6}$/);
    expect(CreateInstanceId("  ")).toContain(`:${process.pid}:`);
  });
});
