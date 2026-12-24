import { ERROR_CODES } from "./Error.Codes.ts";
import type { TNotFoundCode } from "./Error.Codes.ts";

export class AppError extends Error {
  StatusCode: number;
  Code: string;
  Details: unknown[];
  Source: string;

  constructor(Message: string, StatusCode: number, Code: string, Details: unknown[] = []) {
    super(Message);
    this.name = new.target.name;
    this.StatusCode = StatusCode;
    this.Code = Code;
    this.Details = Details;
    this.Source = AppError.DetectSource(this.stack);
    Object.setPrototypeOf(this, new.target.prototype);
  }

  private static DetectSource(Stack: string | undefined): string {
    if (!Stack) return "Unknown";
    const Lines = Stack.split("\n");
    for (let Index = 1; Index < Lines.length; Index++) {
      const Line = Lines[Index];
      if (Line.includes("App.Errors")) continue;
      const Match = Line.match(/([A-Za-z0-9_.-]+)\.[cm]?[jt]s:\d+/);
      if (Match) return Match[1];
    }
    return "Unknown";
  }
}

export class BadRequestError extends AppError {
  constructor(Message: string = "Bad request", Details: unknown[] = [], Code: string = ERROR_CODES.BAD_REQUEST) {
    super(Message, 400, Code, Details);
  }
}

export class ValidationError extends AppError {
  constructor(Message: string = "Validation failed", Details: unknown[] = [], Code: string = ERROR_CODES.VALIDATION_FAILED) {
    super(Message, 400, Code, Details);
  }
}

export class AuthRequiredError extends AppError {
  constructor(Message: string = "Authentication required", Details: unknown[] = [], Code: string = ERROR_CODES.AUTH_REQUIRED) {
    super(Message, 401, Code, Details);
  }
}

export class AuthInvalidError extends AppError {
  constructor(Message: string = "Invalid credentials", Details: unknown[] = [], Code: string = ERROR_CODES.AUTH_INVALID) {
    super(Message, 401, Code, Details);
  }
}

export class ForbiddenError extends AppError {
  constructor(Message: string = "Forbidden", Details: unknown[] = [], Code: string = ERROR_CODES.FORBIDDEN) {
    super(Message, 403, Code, Details);
  }
}

export class NotFoundError extends AppError {
  constructor(Message: string, Details: unknown[], Code: TNotFoundCode) {
    super(Message, 404, Code, Details);
  }
}

export class ConflictError extends AppError {
  constructor(Message: string = "Conflict", Details: unknown[] = [], Code: string = ERROR_CODES.CONFLICT) {
    super(Message, 409, Code, Details);
  }
}

export class RateLimitedError extends AppError {
  RetryAfterSeconds: number | null;

  constructor(Message: string = "Too many requests", RetryAfterSeconds: number | null = null, Details: unknown[] = []) {
    super(Message, 429, ERROR_CODES.RATE_LIMITED, Details);
    this.RetryAfterSeconds = RetryAfterSeconds;
  }
}

export class InternalError extends AppError {
  constructor(Message: string = "Internal server error", Details: unknown[] = []) {
    super(Message, 500, ERROR_CODES.INTERNAL_ERROR, Details);
  }
}

export class ServiceUnavailableError extends AppError {
  RetryAfterSeconds: number | null;

  constructor(
    Message: string = "Service temporarily unavailable",
    Details: unknown[] = [],
    Code: string = ERROR_CODES.SERVICE_UNAVAILABLE,
    RetryAfterSeconds: number | null = null,
  ) {
    super(Message, 503, Code, Details);
    this.RetryAfterSeconds = RetryAfterSeconds;
  }
}

export class UpstreamError extends AppError {
  Status: number | null;
  Body: string;
  Target: string;
  Attempts: number;

  constructor(
    Message: string,
    Code: "UPSTREAM_ERROR" | "UPSTREAM_UNREACHABLE" | "UPSTREAM_TIMEOUT",
    Status: number | null,
    Body: string,
    Target: string,
    Attempts: number,
    Cause?: unknown,
  ) {
    super(Message, Code === ERROR_CODES.UPSTREAM_TIMEOUT ? 504 : 502, Code, []);
    this.Status = Status;
    this.Body = Body;
    this.Target = Target;
    this.Attempts = Attempts;
    if (Cause !== undefined) this.cause = Cause;
  }
}

export const IsAppError = (Value: unknown): Value is AppError => Value instanceof AppError;
