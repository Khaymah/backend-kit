import { describe, expect, it } from "bun:test";
import { Writable } from "node:stream";
import { CreateLogger, NOOP_LOGGER } from "../../Src/Logger/Index.ts";

describe("CreateLogger", () => {
  it("writes PascalCase JSON lines with service, module and serialized errors", async () => {
    const Lines: string[] = [];
    const Destination = new Writable({
      write(Chunk: Buffer, _Encoding: BufferEncoding, Callback: () => void): void {
        Lines.push(Chunk.toString());
        Callback();
      },
    });
    const Logger = CreateLogger("TestService", "Unit", { Level: "info", Pretty: false, Destination });
    Logger.Debug("hidden");
    Logger.Warn("Something odd", { Error: new Error("bad thing"), Count: 2 });
    Logger.Child("Other").Info("From child");
    await new Promise((Resolve) => setTimeout(Resolve, 10));
    expect(Lines.length).toBe(2);
    const First = JSON.parse(Lines[0]) as Record<string, unknown>;
    expect(First).toMatchObject({ Level: "warn", Service: "TestService", Module: "Unit", Message: "Something odd", Count: 2 });
    expect((First.Error as { Message: string }).Message).toBe("bad thing");
    expect(typeof First.Timestamp).toBe("string");
    expect(JSON.parse(Lines[1])).toMatchObject({ Module: "Other", Message: "From child" });
  });

  it("logs the cause chain with its code, and a failed query without its parameter values", async () => {
    const Lines: string[] = [];
    const Destination = new Writable({
      write(Chunk: Buffer, _Encoding: BufferEncoding, Callback: () => void): void {
        Lines.push(Chunk.toString());
        Callback();
      },
    });
    const Logger = CreateLogger("TestService", "Unit", { Level: "info", Pretty: false, Destination });

    const Refused = Object.assign(new Error("connect ECONNREFUSED 10.0.0.5:5432"), { code: "ECONNREFUSED" });
    const Statement = 'select "Id" from "ServiceClients" where "KeyHash" = $1 limit $2';
    const Failed = Object.assign(new Error(`Failed query: ${Statement}\nparams: secret-hash-value,1`, { cause: Refused }), {
      query: Statement,
      params: ["secret-hash-value", 1],
    });
    let Deep = new Error("level 0");
    for (let Level = 1; Level <= 6; Level += 1) Deep = new Error(`level ${Level}`, { cause: Deep });

    Logger.Error("Lookup failed", { Error: Failed });
    Logger.Error("Deep failure", { Error: Deep });
    await new Promise((Resolve) => setTimeout(Resolve, 10));

    expect(Lines[0]).not.toContain("secret-hash-value");
    const First = JSON.parse(Lines[0]) as { Error: { Message: string; Query: string; Stack: string; Cause: { Message: string; Code: string } } };
    expect(First.Error.Message).toBe("Failed query");
    expect(First.Error.Query).toBe(Statement);
    expect(First.Error.Stack).toContain("Failed query");
    expect(First.Error.Cause).toMatchObject({ Message: "connect ECONNREFUSED 10.0.0.5:5432", Code: "ECONNREFUSED" });

    const Second = JSON.parse(Lines[1]) as { Error: { Cause?: { Cause?: { Cause?: { Message: string; Cause?: unknown } } } } };
    expect(Second.Error.Cause?.Cause?.Cause?.Message).toBe("level 3");
    expect(Second.Error.Cause?.Cause?.Cause?.Cause).toBeUndefined();
  });

  it("NOOP_LOGGER accepts every call and returns itself as child", () => {
    NOOP_LOGGER.Error("x");
    NOOP_LOGGER.Warn("x", { A: 1 });
    expect(NOOP_LOGGER.Child("Any")).toBe(NOOP_LOGGER);
  });
});
