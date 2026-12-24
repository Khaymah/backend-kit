import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { z } from "zod";
import { UpstreamError } from "../../Src/Errors/Index.ts";
import { FetchJsonWithRetry, FetchWithRetry, ParseRetryAfterMs } from "../../Src/Http/Index.ts";

const PORT = 3290;
const CLOSED_PORT = 3299;
const BASE = `http://127.0.0.1:${PORT}`;

const Hits = new Map<string, number>();
let Server: ReturnType<typeof Bun.serve>;

const Hit = (Key: string): number => {
  const Count = (Hits.get(Key) ?? 0) + 1;
  Hits.set(Key, Count);
  return Count;
};

const Rejection = async (Pending: Promise<unknown>): Promise<unknown> => {
  try {
    await Pending;
  } catch (ErrorInstance: unknown) {
    return ErrorInstance;
  }
  throw new Error("Expected a rejection");
};

const FAST = { BackoffMs: 10, MaxBackoffMs: 50, NoJitter: true };

beforeAll(() => {
  Server = Bun.serve({
    port: PORT,
    hostname: "127.0.0.1",
    fetch: async (Request: Request): Promise<Response> => {
      const Url = new URL(Request.url);
      const Key = Url.searchParams.get("k") ?? Url.pathname;
      const Count = Hit(Key);
      switch (Url.pathname) {
        case "/ok":
          return Response.json({ Hello: "World", Method: Request.method, Body: Request.method === "POST" ? await Request.text() : null });
        case "/flaky":
          return Count <= 2 ? new Response("temporarily broken", { status: 503 }) : Response.json({ Count });
        case "/rate-limited":
          return Count === 1 ? new Response("slow down", { status: 429, headers: { "Retry-After": "1" } }) : Response.json({ Count });
        case "/not-found":
          return new Response("no such thing", { status: 404 });
        case "/bad-request":
          return new Response("bad", { status: 400 });
        case "/always-500":
          return new Response("still broken", { status: 500 });
        case "/slow":
          await Bun.sleep(400);
          return Response.json({ Late: true });
        case "/not-json":
          return new Response("<html>", { status: 200 });
        case "/stalled-body":
          return new Response(
            new ReadableStream<Uint8Array>({
              start(Controller): void {
                Controller.enqueue(new TextEncoder().encode('{"Hello":'));
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        default:
          return new Response("unknown", { status: 404 });
      }
    },
  });
});

afterAll(() => {
  Server.stop(true);
});

describe("FetchWithRetry", () => {
  it("returns status, headers, body and attempts on success (POST body forwarded)", async () => {
    const Result = await FetchWithRetry(`${BASE}/ok?k=ok1`, { method: "POST", body: "payload" }, FAST);
    expect(Result.Status).toBe(200);
    expect(Result.Attempts).toBe(1);
    expect(Result.Headers.get("content-type")).toContain("application/json");
    expect(JSON.parse(Result.Body)).toEqual({ Hello: "World", Method: "POST", Body: "payload" });
  });

  it("retries 5xx and succeeds (same body re-sent on every attempt)", async () => {
    const Result = await FetchWithRetry(`${BASE}/flaky?k=flaky1`, { method: "POST", body: "x" }, { ...FAST, Retries: 3 });
    expect(Result.Status).toBe(200);
    expect(Result.Attempts).toBe(3);
    expect(Hits.get("flaky1")).toBe(3);
  });

  it("honours Retry-After on 429 (capped by MaxBackoffMs)", async () => {
    const StartedAt = Date.now();
    const Result = await FetchWithRetry(`${BASE}/rate-limited?k=rl1`, {}, { BackoffMs: 10, MaxBackoffMs: 5_000, NoJitter: true });
    expect(Result.Attempts).toBe(2);
    expect(Date.now() - StartedAt).toBeGreaterThanOrEqual(950);

    const CappedStart = Date.now();
    const Capped = await FetchWithRetry(`${BASE}/rate-limited?k=rl2`, {}, { BackoffMs: 10, MaxBackoffMs: 100, NoJitter: true });
    expect(Capped.Attempts).toBe(2);
    expect(Date.now() - CappedStart).toBeLessThan(800);
  });

  it("never retries other 4xx, even when listed in RetryOn, and exposes status and body", async () => {
    const NotFound = await Rejection(FetchWithRetry(`${BASE}/not-found?k=nf1&token=secret`, {}, { ...FAST, Retries: 5 }));
    expect(NotFound).toBeInstanceOf(UpstreamError);
    const Upstream = NotFound as UpstreamError;
    expect(Upstream.Status).toBe(404);
    expect(Upstream.Body).toBe("no such thing");
    expect(Upstream.Attempts).toBe(1);
    expect(Upstream.Code).toBe("UPSTREAM_ERROR");
    expect(Upstream.StatusCode).toBe(502);
    expect(Upstream.Target).toBe(`${BASE}/not-found`);
    expect(Hits.get("nf1")).toBe(1);

    const BadRequest = (await Rejection(FetchWithRetry(`${BASE}/bad-request?k=br1`, {}, { ...FAST, RetryOn: [400, 503] }))) as UpstreamError;
    expect(BadRequest.Status).toBe(400);
    expect(Hits.get("br1")).toBe(1);
  });

  it("gives up after Retries and reports the last status", async () => {
    const Failure = (await Rejection(FetchWithRetry(`${BASE}/always-500?k=a500`, {}, { ...FAST, Retries: 2 }))) as UpstreamError;
    expect(Failure.Status).toBe(500);
    expect(Failure.Body).toBe("still broken");
    expect(Failure.Attempts).toBe(3);
    expect(Hits.get("a500")).toBe(3);
  });

  it("does not retry statuses missing from RetryOn", async () => {
    const Failure = (await Rejection(FetchWithRetry(`${BASE}/always-500?k=a500b`, {}, { ...FAST, Retries: 2, RetryOn: [503] }))) as UpstreamError;
    expect(Failure.Attempts).toBe(1);
  });

  it("retries timeouts and reports UPSTREAM_TIMEOUT (504)", async () => {
    const Failure = (await Rejection(FetchWithRetry(`${BASE}/slow?k=slow1`, {}, { ...FAST, TimeoutMs: 100, Retries: 1 }))) as UpstreamError;
    expect(Failure).toBeInstanceOf(UpstreamError);
    expect(Failure.Code).toBe("UPSTREAM_TIMEOUT");
    expect(Failure.StatusCode).toBe(504);
    expect(Failure.Status).toBeNull();
    expect(Failure.Attempts).toBe(2);
  });

  it("reports a body that stalls after a success status as a timeout, not as an empty success", async () => {
    const Failure = (await Rejection(FetchWithRetry(`${BASE}/stalled-body?k=stall1`, {}, { ...FAST, TimeoutMs: 100, Retries: 1 }))) as UpstreamError;
    expect(Failure).toBeInstanceOf(UpstreamError);
    expect(Failure.Code).toBe("UPSTREAM_TIMEOUT");
    expect(Failure.Attempts).toBe(2);
    const JsonFailure = (await Rejection(FetchJsonWithRetry(`${BASE}/stalled-body?k=stall2`, {}, { ...FAST, TimeoutMs: 100, Retries: 0 }))) as UpstreamError;
    expect(JsonFailure).toBeInstanceOf(UpstreamError);
    expect(JsonFailure.Code).toBe("UPSTREAM_TIMEOUT");
  });

  it("retries network errors and reports UPSTREAM_UNREACHABLE", async () => {
    const Failure = (await Rejection(FetchWithRetry(`http://127.0.0.1:${CLOSED_PORT}/x`, {}, { ...FAST, Retries: 2 }))) as UpstreamError;
    expect(Failure).toBeInstanceOf(UpstreamError);
    expect(Failure.Code).toBe("UPSTREAM_UNREACHABLE");
    expect(Failure.Attempts).toBe(3);
  });

  it("stops immediately when the caller aborts", async () => {
    const Controller = new AbortController();
    setTimeout(() => Controller.abort(), 50);
    const StartedAt = Date.now();
    await Rejection(FetchWithRetry(`${BASE}/always-500?k=abort1`, { signal: Controller.signal }, { BackoffMs: 2_000, MaxBackoffMs: 2_000, Retries: 3, NoJitter: true }));
    expect(Date.now() - StartedAt).toBeLessThan(1_000);
    expect(Hits.get("abort1")).toBe(1);
  });
});

describe("FetchJsonWithRetry", () => {
  it("decodes and validates JSON", async () => {
    const Schema = z.object({ Hello: z.string() });
    const Result = await FetchJsonWithRetry(`${BASE}/ok?k=json1`, {}, { ...FAST, Parse: (Raw) => Schema.parse(Raw) });
    expect(Result.Hello).toBe("World");
  });

  it("turns invalid JSON and contract violations into UpstreamError", async () => {
    const InvalidJson = await Rejection(FetchJsonWithRetry(`${BASE}/not-json?k=nj1`, {}, FAST));
    expect(InvalidJson).toBeInstanceOf(UpstreamError);
    expect((InvalidJson as Error).message).toContain("invalid JSON");
    const Schema = z.object({ Missing: z.number() });
    const Violation = await Rejection(FetchJsonWithRetry(`${BASE}/ok?k=json2`, {}, { ...FAST, Parse: (Raw) => Schema.parse(Raw) }));
    expect(Violation).toBeInstanceOf(UpstreamError);
    expect((Violation as Error).message).toBe("Upstream returned an unexpected body");
  });
});

describe("ParseRetryAfterMs", () => {
  it("parses seconds and HTTP dates", () => {
    const Now = Date.parse("2026-01-01T00:00:00Z");
    expect(ParseRetryAfterMs("2", Now)).toBe(2_000);
    expect(ParseRetryAfterMs("Thu, 01 Jan 2026 00:00:03 GMT", Now)).toBe(3_000);
    expect(ParseRetryAfterMs("garbage", Now)).toBeNull();
    expect(ParseRetryAfterMs(null, Now)).toBeNull();
  });
});
