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

  it("NOOP_LOGGER accepts every call and returns itself as child", () => {
    NOOP_LOGGER.Error("x");
    NOOP_LOGGER.Warn("x", { A: 1 });
    expect(NOOP_LOGGER.Child("Any")).toBe(NOOP_LOGGER);
  });
});
