import { describe, expect, it } from "bun:test";
import { RunHealthChecks } from "../../Src/Http/Index.ts";

describe("RunHealthChecks", () => {
  it("reports every check as ok when all pass", async () => {
    const Results = await RunHealthChecks({ Postgres: async () => true, Redis: () => undefined });
    expect(Results.map((Check) => [Check.Name, Check.Ok])).toEqual([["Postgres", true], ["Redis", true]]);
    expect(Results.every((Check) => typeof Check.LatencyMs === "number" && Check.Error === undefined)).toBe(true);
  });

  it("lists failed, throwing and timed-out checks", async () => {
    const Results = await RunHealthChecks(
      {
        Postgres: async () => true,
        Redis: async () => false,
        Provider: async () => {
          throw new Error("connection refused");
        },
        Sync: () => {
          throw new Error("not configured");
        },
        Slow: () => new Promise<boolean>(() => undefined),
      },
      50,
    );
    expect(Results.map((Check) => [Check.Name, Check.Ok, Check.Error ?? null])).toEqual([
      ["Postgres", true, null],
      ["Redis", false, "Check failed"],
      ["Provider", false, "connection refused"],
      ["Sync", false, "not configured"],
      ["Slow", false, "Timed out after 50 ms"],
    ]);
  });
});
