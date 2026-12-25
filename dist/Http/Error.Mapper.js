"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToErrorBody = exports.MapClientStatusError = exports.CreateErrorMapper = exports.MapClientStatusToCode = exports.DEFAULT_RETRY_AFTER_SECONDS = void 0;
const zod_1 = require("zod");
const App_Errors_ts_1 = require("../Errors/App.Errors.js");
const Error_Codes_ts_1 = require("../Errors/Error.Codes.js");
const Logger_ts_1 = require("../Logger/Logger.js");
const Contract_ts_1 = require("./Contract.js");
const Request_Id_ts_1 = require("./Request.Id.js");
const Validation_Details_ts_1 = require("./Validation.Details.js");
exports.DEFAULT_RETRY_AFTER_SECONDS = 5;
const INTERNAL_ERROR_MESSAGE = "Internal server error";
const CLIENT_STATUS_CODES = {
    401: Error_Codes_ts_1.ERROR_CODES.AUTH_REQUIRED,
    403: Error_Codes_ts_1.ERROR_CODES.FORBIDDEN,
    404: Error_Codes_ts_1.ERROR_CODES.NOT_FOUND,
    405: Error_Codes_ts_1.ERROR_CODES.METHOD_NOT_ALLOWED,
    409: Error_Codes_ts_1.ERROR_CODES.CONFLICT,
    413: Error_Codes_ts_1.ERROR_CODES.PAYLOAD_TOO_LARGE,
    415: Error_Codes_ts_1.ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
    429: Error_Codes_ts_1.ERROR_CODES.RATE_LIMITED,
};
const MapClientStatusToCode = (Status) => CLIENT_STATUS_CODES[Status] ?? Error_Codes_ts_1.ERROR_CODES.BAD_REQUEST;
exports.MapClientStatusToCode = MapClientStatusToCode;
const SanitizeDetails = (Details) => Details.filter((Detail) => !(Detail instanceof Error));
const RetryAfterOf = (ErrorInstance) => {
    if (ErrorInstance.StatusCode !== 429 && ErrorInstance.StatusCode !== 503)
        return null;
    const Hint = ErrorInstance instanceof App_Errors_ts_1.RateLimitedError || ErrorInstance instanceof App_Errors_ts_1.ServiceUnavailableError
        ? ErrorInstance.RetryAfterSeconds
        : null;
    return Hint ?? exports.DEFAULT_RETRY_AFTER_SECONDS;
};
const LogContextOf = (ErrorInstance, Request) => {
    const Context = {
        ...Request,
        Code: ErrorInstance.Code,
        Source: ErrorInstance.Source,
        ErrorMessage: ErrorInstance.message,
    };
    if (ErrorInstance.StatusCode < 500)
        return Context;
    Context.Error = ErrorInstance;
    if (ErrorInstance.cause !== undefined)
        Context.Cause = ErrorInstance.cause;
    if (ErrorInstance instanceof App_Errors_ts_1.UpstreamError) {
        Context.Target = ErrorInstance.Target;
        Context.UpstreamStatus = ErrorInstance.Status;
        Context.Attempts = ErrorInstance.Attempts;
    }
    return Context;
};
const ToMapped = (Request, Status, Code, Message, Details) => ({
    Status,
    Code,
    Message,
    Details,
    RequestId: Request.RequestId,
    Headers: { [Request_Id_ts_1.REQUEST_ID_HEADER]: Request.RequestId },
});
const CreateErrorMapper = (Logger = Logger_ts_1.NOOP_LOGGER) => {
    return (ErrorInstance, Request) => {
        if (ErrorInstance instanceof App_Errors_ts_1.AppError) {
            const LogContext = LogContextOf(ErrorInstance, Request);
            if (ErrorInstance.StatusCode >= 500)
                Logger.Error("Application error", LogContext);
            else
                Logger.Warn("Application error", LogContext);
            const Safe = SanitizeDetails(ErrorInstance.Details);
            const Details = ErrorInstance.Code === Error_Codes_ts_1.ERROR_CODES.VALIDATION_FAILED ? (0, Validation_Details_ts_1.FormatValidationIssues)(Safe) : Safe;
            const Mapped = ToMapped(Request, ErrorInstance.StatusCode, ErrorInstance.Code, ErrorInstance.message, Details);
            const RetryAfterSeconds = RetryAfterOf(ErrorInstance);
            if (RetryAfterSeconds !== null)
                Mapped.Headers["Retry-After"] = String(Math.max(0, Math.ceil(RetryAfterSeconds)));
            return Mapped;
        }
        if (ErrorInstance instanceof zod_1.ZodError) {
            Logger.Warn("Validation error", { ...Request, Issues: ErrorInstance.issues.length });
            return ToMapped(Request, 400, Error_Codes_ts_1.ERROR_CODES.VALIDATION_FAILED, "Validation failed", (0, Validation_Details_ts_1.FormatValidationIssues)(ErrorInstance.issues));
        }
        Logger.Error("Unhandled error", { ...Request, Error: ErrorInstance });
        return ToMapped(Request, 500, Error_Codes_ts_1.ERROR_CODES.INTERNAL_ERROR, INTERNAL_ERROR_MESSAGE, []);
    };
};
exports.CreateErrorMapper = CreateErrorMapper;
const MapClientStatusError = (Status, Message, Request, Logger = Logger_ts_1.NOOP_LOGGER, Carried = {}) => {
    if (Status < 400 || Status > 499) {
        Logger.Error("Unexpected framework status", { ...Request, Status, ErrorMessage: Message });
        return ToMapped(Request, 500, Error_Codes_ts_1.ERROR_CODES.INTERNAL_ERROR, INTERNAL_ERROR_MESSAGE, []);
    }
    Logger.Warn("HTTP exception", { ...Request, Status, ErrorMessage: Message });
    const Mapped = ToMapped(Request, Status, (0, exports.MapClientStatusToCode)(Status), Message.length > 0 ? Message : "Request rejected", []);
    const RetryAfter = Carried.RetryAfter || (Status === 429 ? String(exports.DEFAULT_RETRY_AFTER_SECONDS) : null);
    if (RetryAfter)
        Mapped.Headers["Retry-After"] = RetryAfter;
    if (Carried.WwwAuthenticate)
        Mapped.Headers["WWW-Authenticate"] = Carried.WwwAuthenticate;
    return Mapped;
};
exports.MapClientStatusError = MapClientStatusError;
const ToErrorBody = (Mapped) => (0, Contract_ts_1.BuildErrorBody)(Mapped.Code, Mapped.Message, Mapped.Details, Mapped.RequestId);
exports.ToErrorBody = ToErrorBody;
