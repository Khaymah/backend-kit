import { describe, expect, it } from "bun:test";
import {
  AppError,
  AuthInvalidError,
  AuthRequiredError,
  BadRequestError,
  ConflictError,
  ERROR_CODES,
  ForbiddenError,
  InternalError,
  IsAppError,
  NotFoundError,
  RateLimitedError,
  ServiceUnavailableError,
  UpstreamError,
  ValidationError,
} from "../../Src/Errors/Index.ts";

describe("AppError subclasses", () => {
  it("carry the contract status and code for each generic case", () => {
    const Cases: Array<[AppError, number, string]> = [
      [new BadRequestError(), 400, "BAD_REQUEST"],
      [new BadRequestError("Bad cursor", [], ERROR_CODES.INVALID_CURSOR), 400, "INVALID_CURSOR"],
      [new ValidationError(), 400, "VALIDATION_FAILED"],
      [new AuthRequiredError(), 401, "AUTH_REQUIRED"],
      [new AuthInvalidError(), 401, "AUTH_INVALID"],
      [new ForbiddenError(), 403, "FORBIDDEN"],
      [new NotFoundError("Order not found", [], "ORDER_NOT_FOUND"), 404, "ORDER_NOT_FOUND"],
      [new ConflictError(), 409, "CONFLICT"],
      [new ConflictError("Stale", [], ERROR_CODES.EDIT_CONFLICT), 409, "EDIT_CONFLICT"],
      [new RateLimitedError(), 429, "RATE_LIMITED"],
      [new InternalError(), 500, "INTERNAL_ERROR"],
      [new ServiceUnavailableError(), 503, "SERVICE_UNAVAILABLE"],
      [new ServiceUnavailableError("Busy", [], ERROR_CODES.OVERLOADED, 5), 503, "OVERLOADED"],
    ];
    for (const [ErrorInstance, Status, Code] of Cases) {
      expect([ErrorInstance.StatusCode, ErrorInstance.Code]).toEqual([Status, Code]);
      expect(ErrorInstance.Details).toEqual([]);
    }
  });

  it("stay instances of AppError and Error, named after the subclass", () => {
    const ErrorInstance = new ConflictError("Already exists", [{ Field: "Slug" }]);
    expect(ErrorInstance).toBeInstanceOf(ConflictError);
    expect(ErrorInstance).toBeInstanceOf(AppError);
    expect(ErrorInstance).toBeInstanceOf(Error);
    expect(ErrorInstance.name).toBe("ConflictError");
    expect(ErrorInstance.message).toBe("Already exists");
    expect(ErrorInstance.Details).toEqual([{ Field: "Slug" }]);
    expect(IsAppError(ErrorInstance)).toBe(true);
    expect(IsAppError(new Error("plain"))).toBe(false);
  });

  it("record the file that threw as Source", () => {
    expect(new BadRequestError().Source).toBe("Errors.unit.test");
  });

  it("keep the retry hint on 429 and 503", () => {
    expect(new RateLimitedError("Slow down", 7.2).RetryAfterSeconds).toBe(7.2);
    expect(new RateLimitedError().RetryAfterSeconds).toBeNull();
    expect(new ServiceUnavailableError("Busy", [], ERROR_CODES.OVERLOADED, 5).RetryAfterSeconds).toBe(5);
    expect(new ServiceUnavailableError().RetryAfterSeconds).toBeNull();
  });
});

describe("UpstreamError", () => {
  it("is 504 for a timeout and 502 otherwise, and keeps the attempt summary off the details", () => {
    const Cause = new Error("socket hang up");
    const Timeout = new UpstreamError("Upstream timed out", "UPSTREAM_TIMEOUT", null, "", "https://x.test/a", 2, Cause);
    expect(Timeout.StatusCode).toBe(504);
    expect(Timeout.cause).toBe(Cause);
    const Unreachable = new UpstreamError("Upstream unreachable", "UPSTREAM_UNREACHABLE", null, "", "https://x.test/a", 1);
    expect(Unreachable.StatusCode).toBe(502);
    const Failed = new UpstreamError("Upstream responded with status 503", "UPSTREAM_ERROR", 503, "busy", "https://x.test/a", 3);
    expect(Failed.StatusCode).toBe(502);
    expect(Failed.Details).toEqual([]);
    expect([Failed.Status, Failed.Body, Failed.Target, Failed.Attempts]).toEqual([503, "busy", "https://x.test/a", 3]);
  });
});
