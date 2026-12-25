import { describe, expect, it } from "bun:test";
import { z } from "zod";
import {
  AppError,
  ConflictError,
  ERROR_CODES,
  InternalError,
  NotFoundError,
  RateLimitedError,
  ServiceUnavailableError,
  UpstreamError,
  ValidationError,
} from "../../Src/Errors/Index.ts";
import {
  CreateErrorMapper,
  DEFAULT_RETRY_AFTER_SECONDS,
  MapClientStatusError,
  MapClientStatusToCode,
  MAX_VALIDATION_DETAILS,
  ToErrorBody,
} from "../../Src/Http/Index.ts";
import type { TRequestInfo } from "../../Src/Http/Index.ts";
import type { ILogger, TLogContext } from "../../Src/Logger/Index.ts";

const REQUEST: TRequestInfo = { Method: "GET", Path: "/things", RequestId: "req-12345678" };
const ThingSchema = z.object({ Name: z.string().min(2), Count: z.number().int().positive() });

const ParseFailure = (): unknown => {
  try {
    ThingSchema.parse({ Name: "x", Count: -1 });
  } catch (ErrorInstance: unknown) {
    return ErrorInstance;
  }
  throw new Error("Schema accepted invalid input");
};

type TLogLine = { Level: "Error" | "Warn" | "Info" | "Debug"; Message: string; Context?: TLogContext };

const RecordingLogger = (Lines: TLogLine[]): ILogger => {
  const Logger: ILogger = {
    Error: (Message, Context) => void Lines.push({ Level: "Error", Message, Context }),
    Warn: (Message, Context) => void Lines.push({ Level: "Warn", Message, Context }),
    Info: (Message, Context) => void Lines.push({ Level: "Info", Message, Context }),
    Debug: (Message, Context) => void Lines.push({ Level: "Debug", Message, Context }),
    Child: () => Logger,
  };
  return Logger;
};

const MapError = CreateErrorMapper();

describe("CreateErrorMapper", () => {
  it("maps AppError subclasses to their status, stable code and details", () => {
    expect(MapError(new NotFoundError("Channel not found", [], "CHANNEL_NOT_FOUND"), REQUEST)).toMatchObject({
      Status: 404,
      Code: "CHANNEL_NOT_FOUND",
      Message: "Channel not found",
      Details: [],
    });
    expect(MapError(new ConflictError("Already exists", [{ Field: "Slug" }]), REQUEST)).toMatchObject({
      Status: 409,
      Code: "CONFLICT",
      Details: [{ Field: "Slug" }],
    });
    expect(MapError(new AppError("Out of stock", 422, "OUT_OF_STOCK", [{ ProductId: "p1" }]), REQUEST)).toMatchObject({
      Status: 422,
      Code: "OUT_OF_STOCK",
      Details: [{ ProductId: "p1" }],
    });
  });

  it("keeps the upstream address, its response body and the attempt count out of the response", () => {
    const Upstream = new UpstreamError("Upstream responded with status 401", "UPSTREAM_ERROR", 401, "denied", "https://api.x.test/bot123:TOKEN/send", 3);
    const Mapped = MapError(Upstream, REQUEST);
    expect([Mapped.Status, Mapped.Code, Mapped.Details]).toEqual([502, "UPSTREAM_ERROR", []]);
    const Sent = JSON.stringify([ToErrorBody(Mapped), Mapped.Headers]);
    for (const Hidden of ["api.x.test", "TOKEN", "denied", "Attempts", "Target"]) expect(Sent).not.toContain(Hidden);
    expect(Mapped.Message).toBe("Upstream responded with status 401");
    const Timeout = new UpstreamError("Upstream timed out after 100 ms", "UPSTREAM_TIMEOUT", null, "", "https://api.x.test/a", 2);
    expect(MapError(Timeout, REQUEST)).toMatchObject({ Status: 504, Code: "UPSTREAM_TIMEOUT", Details: [] });
  });

  it("puts the request id in the result and in the X-Request-Id header for every outcome", () => {
    const Outcomes = [
      MapError(new ConflictError(), REQUEST),
      MapError(ParseFailure(), REQUEST),
      MapError(new Error("boom"), REQUEST),
      MapClientStatusError(404, "Route GET /nope not found", REQUEST),
      MapClientStatusError(503, "down", REQUEST),
    ];
    for (const Mapped of Outcomes) {
      expect(Mapped.RequestId).toBe("req-12345678");
      expect(Mapped.Headers["X-Request-Id"]).toBe("req-12345678");
    }
  });

  it("sets Retry-After in whole seconds on every 429 and 503, with a default when the error has no hint", () => {
    expect(MapError(new RateLimitedError("Slow down", 7.2), REQUEST).Headers["Retry-After"]).toBe("8");
    expect(MapError(new RateLimitedError("Slow down", -3), REQUEST).Headers["Retry-After"]).toBe("0");
    const Overloaded = MapError(new ServiceUnavailableError("Busy", [], ERROR_CODES.OVERLOADED, 12), REQUEST);
    expect([Overloaded.Status, Overloaded.Code, Overloaded.Headers["Retry-After"]]).toEqual([503, "OVERLOADED", "12"]);
    expect(DEFAULT_RETRY_AFTER_SECONDS).toBe(5);
    expect(MapError(new RateLimitedError(), REQUEST).Headers["Retry-After"]).toBe("5");
    expect(MapError(new ServiceUnavailableError(), REQUEST).Headers["Retry-After"]).toBe("5");
    expect(MapError(new AppError("Busy", 503, "OVERLOADED"), REQUEST).Headers["Retry-After"]).toBe("5");
    for (const Other of [new ConflictError(), new InternalError(), new Error("boom")]) {
      expect("Retry-After" in MapError(Other, REQUEST).Headers).toBe(false);
    }
  });

  it("turns a ZodError into 400 VALIDATION_FAILED with field errors", () => {
    const Mapped = MapError(ParseFailure(), REQUEST);
    expect([Mapped.Status, Mapped.Code, Mapped.Message]).toEqual([400, "VALIDATION_FAILED", "Validation failed"]);
    const Details = Mapped.Details as Array<{ Field: string; Code: string; Message: string }>;
    expect(Details.map((Detail) => Detail.Field).sort()).toEqual(["Count", "Name"]);
    expect(Details.every((Detail) => Detail.Code === "too_small")).toBe(true);
  });

  it("normalizes every ValidationError detail on its own: raw issues, ready field errors and a mix", () => {
    const Raw = { path: ["Items", 0, "Quantity"], code: "too_big", message: "Too big", maximum: 50, input: 9041 };
    const Ready = { Field: "Email", Code: "invalid_format", Message: "Invalid email" };
    const Mapped = MapError(new ValidationError("Invalid request json", [Ready, Raw]), REQUEST);
    expect(Mapped.Status).toBe(400);
    expect(Mapped.Details).toEqual([
      { Field: "Email", Code: "invalid_format", Message: "Invalid email" },
      { Field: "Items.0.Quantity", Code: "too_big", Message: "Too big", Params: { Max: 50 } },
    ]);
  });

  it("strips extra keys from ready field errors, fills a missing code and caps the list", () => {
    const Leaky = { Field: "Password", Message: "Too weak", Value: "hunter2", Params: { Min: 12 } };
    const Mapped = MapError(new ValidationError("Invalid request json", [Leaky]), REQUEST);
    expect(Mapped.Details).toEqual([{ Field: "Password", Code: "invalid", Message: "Too weak", Params: { Min: 12 } }]);
    expect(JSON.stringify(ToErrorBody(Mapped))).not.toContain("hunter2");
    const Many = Array.from({ length: 200 }, (_, Index) => ({ Field: `Rows.${Index}`, Code: "custom", Message: "Bad" }));
    expect(MapError(new ValidationError("Invalid request json", Many), REQUEST).Details.length).toBe(MAX_VALIDATION_DETAILS);
  });

  it("drops Error objects from details", () => {
    const Mapped = MapError(new ConflictError("Already exists", [new Error("driver detail"), { Field: "Slug" }]), REQUEST);
    expect(Mapped.Details).toEqual([{ Field: "Slug" }]);
    expect(JSON.stringify(ToErrorBody(Mapped))).not.toContain("driver detail");
  });

  it("hides unknown errors behind 500 INTERNAL_ERROR", () => {
    for (const Thrown of [new Error("secret internal detail"), "secret internal detail", { Sql: "secret internal detail" }, null]) {
      const Mapped = MapError(Thrown, REQUEST);
      expect([Mapped.Status, Mapped.Code, Mapped.Message, Mapped.Details]).toEqual([500, "INTERNAL_ERROR", "Internal server error", []]);
      expect(JSON.stringify(ToErrorBody(Mapped))).not.toContain("secret internal detail");
    }
  });

  it("logs 4xx as warnings and 5xx as errors with the error itself, under keys that do not replace the log message", () => {
    const Lines: TLogLine[] = [];
    const Mapper = CreateErrorMapper(RecordingLogger(Lines));
    const Internal = new InternalError("Ledger out of balance");
    const Unknown = new Error("boom");
    Mapper(new ConflictError("Already exists"), REQUEST);
    Mapper(Internal, REQUEST);
    Mapper(ParseFailure(), REQUEST);
    Mapper(Unknown, REQUEST);
    expect(Lines.map((Line) => [Line.Level, Line.Message])).toEqual([
      ["Warn", "Application error"],
      ["Error", "Application error"],
      ["Warn", "Validation error"],
      ["Error", "Unhandled error"],
    ]);
    expect(Lines[0].Context).toEqual({
      Method: "GET",
      Path: "/things",
      RequestId: "req-12345678",
      Code: "CONFLICT",
      Source: "Error.Mapper.unit.test",
      ErrorMessage: "Already exists",
    });
    expect(Lines[1].Context).toMatchObject({ Code: "INTERNAL_ERROR", ErrorMessage: "Ledger out of balance" });
    expect(Lines[1].Context?.Error).toBe(Internal);
    expect(Lines[2].Context).toMatchObject({ RequestId: "req-12345678", Issues: 2 });
    expect(Lines[3].Context?.Error).toBe(Unknown);
    expect(Lines.every((Line) => !("Message" in (Line.Context ?? {})))).toBe(true);
  });

  it("logs where an upstream failure happened", () => {
    const Lines: TLogLine[] = [];
    const Cause = new Error("connect ECONNREFUSED");
    const Upstream = new UpstreamError("Upstream unreachable", "UPSTREAM_UNREACHABLE", null, "", "https://api.x.test/a", 3, Cause);
    CreateErrorMapper(RecordingLogger(Lines))(Upstream, REQUEST);
    expect(Lines.length).toBe(1);
    expect(Lines[0].Level).toBe("Error");
    expect(Lines[0].Context).toMatchObject({ Target: "https://api.x.test/a", UpstreamStatus: null, Attempts: 3 });
    expect(Lines[0].Context?.Cause).toBe(Cause);
  });
});

describe("MapClientStatusError headers", () => {
  it("adds Retry-After to a 429, keeps a carried hint, and carries WWW-Authenticate", () => {
    expect(MapClientStatusError(429, "Slow down", REQUEST).Headers["Retry-After"]).toBe("5");
    expect(MapClientStatusError(429, "Slow down", REQUEST, undefined, { RetryAfter: "42" }).Headers["Retry-After"]).toBe("42");
    expect(MapClientStatusError(429, "Slow down", REQUEST, undefined, { RetryAfter: "" }).Headers["Retry-After"]).toBe("5");
    expect(MapClientStatusError(413, "Body too large", REQUEST).Headers["Retry-After"]).toBeUndefined();
    expect(MapClientStatusError(401, "Unauthorized", REQUEST, undefined, { WwwAuthenticate: "Basic" }).Headers).toEqual({
      "X-Request-Id": REQUEST.RequestId,
      "WWW-Authenticate": "Basic",
    });
    expect(MapClientStatusError(503, "down", REQUEST, undefined, { RetryAfter: "9", WwwAuthenticate: "Basic" }).Headers).toEqual({
      "X-Request-Id": REQUEST.RequestId,
    });
  });
});

describe("MapClientStatusError", () => {
  it("maps a framework 4xx status to its generic code", () => {
    expect(MapClientStatusError(413, "Body too large", REQUEST)).toMatchObject({ Status: 413, Code: "PAYLOAD_TOO_LARGE", Message: "Body too large", Details: [] });
    expect(MapClientStatusError(404, "Route GET /nope not found", REQUEST)).toMatchObject({ Status: 404, Code: "NOT_FOUND" });
    expect(MapClientStatusError(418, "", REQUEST)).toMatchObject({ Status: 418, Code: "BAD_REQUEST", Message: "Request rejected" });
  });

  it("answers 500 INTERNAL_ERROR with a fixed message for anything outside 4xx", () => {
    for (const Status of [500, 503, 302, 200]) {
      const Mapped = MapClientStatusError(Status, "db 10.0.0.5 down", REQUEST);
      expect([Mapped.Status, Mapped.Code, Mapped.Message, Mapped.Details]).toEqual([500, "INTERNAL_ERROR", "Internal server error", []]);
    }
  });

  it("logs a 4xx as a warning and anything else as an error", () => {
    const Lines: TLogLine[] = [];
    const Logger = RecordingLogger(Lines);
    MapClientStatusError(413, "Body too large", REQUEST, Logger);
    MapClientStatusError(503, "db 10.0.0.5 down", REQUEST, Logger);
    expect(Lines).toEqual([
      {
        Level: "Warn",
        Message: "HTTP exception",
        Context: { Method: "GET", Path: "/things", RequestId: "req-12345678", Status: 413, ErrorMessage: "Body too large" },
      },
      {
        Level: "Error",
        Message: "Unexpected framework status",
        Context: { Method: "GET", Path: "/things", RequestId: "req-12345678", Status: 503, ErrorMessage: "db 10.0.0.5 down" },
      },
    ]);
  });

  it("covers every generic client status", () => {
    const Pairs = [401, 403, 404, 405, 409, 413, 415, 429, 400, 422].map((Status) => [Status, MapClientStatusToCode(Status)]);
    expect(Pairs).toEqual([
      [401, "AUTH_REQUIRED"],
      [403, "FORBIDDEN"],
      [404, "NOT_FOUND"],
      [405, "METHOD_NOT_ALLOWED"],
      [409, "CONFLICT"],
      [413, "PAYLOAD_TOO_LARGE"],
      [415, "UNSUPPORTED_MEDIA_TYPE"],
      [429, "RATE_LIMITED"],
      [400, "BAD_REQUEST"],
      [422, "BAD_REQUEST"],
    ]);
  });
});

describe("ToErrorBody", () => {
  it("builds the contract error body", () => {
    const Body = ToErrorBody(MapError(new NotFoundError("Channel not found", [], "CHANNEL_NOT_FOUND"), REQUEST));
    expect(Body).toEqual({
      Success: false,
      Error: { Code: "CHANNEL_NOT_FOUND", Message: "Channel not found", Details: [], RequestId: "req-12345678" },
    });
  });
});
