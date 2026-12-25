import { ZodError } from "zod";
import { AppError, RateLimitedError, ServiceUnavailableError, UpstreamError } from "../Errors/App.Errors.ts";
import { ERROR_CODES } from "../Errors/Error.Codes.ts";
import type { ILogger, TLogContext } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";
import { BuildErrorBody } from "./Contract.ts";
import type { TApiErrorResponse } from "./Contract.ts";
import { REQUEST_ID_HEADER } from "./Request.Id.ts";
import { FormatValidationIssues } from "./Validation.Details.ts";

export const DEFAULT_RETRY_AFTER_SECONDS = 5;

const INTERNAL_ERROR_MESSAGE = "Internal server error";

export type TRequestInfo = {
  Method: string;
  Path: string;
  RequestId: string;
};

export type TMappedError = {
  Status: number;
  Code: string;
  Message: string;
  Details: unknown[];
  RequestId: string;
  Headers: Record<string, string>;
};

export type TErrorMapper = (ErrorInstance: unknown, Request: TRequestInfo) => TMappedError;

export type TCarriedHeaders = {
  RetryAfter?: string | null;
  WwwAuthenticate?: string | null;
};

const CLIENT_STATUS_CODES: Record<number, string> = {
  401: ERROR_CODES.AUTH_REQUIRED,
  403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND,
  405: ERROR_CODES.METHOD_NOT_ALLOWED,
  409: ERROR_CODES.CONFLICT,
  413: ERROR_CODES.PAYLOAD_TOO_LARGE,
  415: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
  429: ERROR_CODES.RATE_LIMITED,
};

export const MapClientStatusToCode = (Status: number): string => CLIENT_STATUS_CODES[Status] ?? ERROR_CODES.BAD_REQUEST;

const SanitizeDetails = (Details: unknown[]): unknown[] => Details.filter((Detail) => !(Detail instanceof Error));

const RetryAfterOf = (ErrorInstance: AppError): number | null => {
  if (ErrorInstance.StatusCode !== 429 && ErrorInstance.StatusCode !== 503) return null;
  const Hint =
    ErrorInstance instanceof RateLimitedError || ErrorInstance instanceof ServiceUnavailableError
      ? ErrorInstance.RetryAfterSeconds
      : null;
  return Hint ?? DEFAULT_RETRY_AFTER_SECONDS;
};

const LogContextOf = (ErrorInstance: AppError, Request: TRequestInfo): TLogContext => {
  const Context: TLogContext = {
    ...Request,
    Code: ErrorInstance.Code,
    Source: ErrorInstance.Source,
    ErrorMessage: ErrorInstance.message,
  };
  if (ErrorInstance.StatusCode < 500) return Context;
  Context.Error = ErrorInstance;
  if (ErrorInstance.cause !== undefined) Context.Cause = ErrorInstance.cause;
  if (ErrorInstance instanceof UpstreamError) {
    Context.Target = ErrorInstance.Target;
    Context.UpstreamStatus = ErrorInstance.Status;
    Context.Attempts = ErrorInstance.Attempts;
  }
  return Context;
};

const ToMapped = (Request: TRequestInfo, Status: number, Code: string, Message: string, Details: unknown[]): TMappedError => ({
  Status,
  Code,
  Message,
  Details,
  RequestId: Request.RequestId,
  Headers: { [REQUEST_ID_HEADER]: Request.RequestId },
});

export const CreateErrorMapper = (Logger: ILogger = NOOP_LOGGER): TErrorMapper => {
  return (ErrorInstance: unknown, Request: TRequestInfo): TMappedError => {
    if (ErrorInstance instanceof AppError) {
      const LogContext = LogContextOf(ErrorInstance, Request);
      if (ErrorInstance.StatusCode >= 500) Logger.Error("Application error", LogContext);
      else Logger.Warn("Application error", LogContext);
      const Safe = SanitizeDetails(ErrorInstance.Details);
      const Details = ErrorInstance.Code === ERROR_CODES.VALIDATION_FAILED ? FormatValidationIssues(Safe) : Safe;
      const Mapped = ToMapped(Request, ErrorInstance.StatusCode, ErrorInstance.Code, ErrorInstance.message, Details);
      const RetryAfterSeconds = RetryAfterOf(ErrorInstance);
      if (RetryAfterSeconds !== null) Mapped.Headers["Retry-After"] = String(Math.max(0, Math.ceil(RetryAfterSeconds)));
      return Mapped;
    }

    if (ErrorInstance instanceof ZodError) {
      Logger.Warn("Validation error", { ...Request, Issues: ErrorInstance.issues.length });
      return ToMapped(Request, 400, ERROR_CODES.VALIDATION_FAILED, "Validation failed", FormatValidationIssues(ErrorInstance.issues));
    }

    Logger.Error("Unhandled error", { ...Request, Error: ErrorInstance });
    return ToMapped(Request, 500, ERROR_CODES.INTERNAL_ERROR, INTERNAL_ERROR_MESSAGE, []);
  };
};

export const MapClientStatusError = (
  Status: number,
  Message: string,
  Request: TRequestInfo,
  Logger: ILogger = NOOP_LOGGER,
  Carried: TCarriedHeaders = {},
): TMappedError => {
  if (Status < 400 || Status > 499) {
    Logger.Error("Unexpected framework status", { ...Request, Status, ErrorMessage: Message });
    return ToMapped(Request, 500, ERROR_CODES.INTERNAL_ERROR, INTERNAL_ERROR_MESSAGE, []);
  }
  Logger.Warn("HTTP exception", { ...Request, Status, ErrorMessage: Message });
  const Mapped = ToMapped(Request, Status, MapClientStatusToCode(Status), Message.length > 0 ? Message : "Request rejected", []);
  const RetryAfter = Carried.RetryAfter || (Status === 429 ? String(DEFAULT_RETRY_AFTER_SECONDS) : null);
  if (RetryAfter) Mapped.Headers["Retry-After"] = RetryAfter;
  if (Carried.WwwAuthenticate) Mapped.Headers["WWW-Authenticate"] = Carried.WwwAuthenticate;
  return Mapped;
};

export const ToErrorBody = (Mapped: TMappedError): TApiErrorResponse =>
  BuildErrorBody(Mapped.Code, Mapped.Message, Mapped.Details, Mapped.RequestId);
