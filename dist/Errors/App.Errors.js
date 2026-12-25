"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.IsAppError = exports.UpstreamError = exports.ServiceUnavailableError = exports.InternalError = exports.RateLimitedError = exports.ConflictError = exports.NotFoundError = exports.ForbiddenError = exports.AuthInvalidError = exports.AuthRequiredError = exports.ValidationError = exports.BadRequestError = exports.AppError = void 0;
const Error_Codes_ts_1 = require("./Error.Codes.js");
class AppError extends Error {
    StatusCode;
    Code;
    Details;
    Source;
    constructor(Message, StatusCode, Code, Details = []) {
        super(Message);
        this.name = new.target.name;
        this.StatusCode = StatusCode;
        this.Code = Code;
        this.Details = Details;
        this.Source = AppError.DetectSource(this.stack);
        Object.setPrototypeOf(this, new.target.prototype);
    }
    static DetectSource(Stack) {
        if (!Stack)
            return "Unknown";
        const Lines = Stack.split("\n");
        for (let Index = 1; Index < Lines.length; Index++) {
            const Line = Lines[Index];
            if (Line.includes("App.Errors"))
                continue;
            const Match = Line.match(/([A-Za-z0-9_.-]+)\.[cm]?[jt]s:\d+/);
            if (Match)
                return Match[1];
        }
        return "Unknown";
    }
}
exports.AppError = AppError;
class BadRequestError extends AppError {
    constructor(Message = "Bad request", Details = [], Code = Error_Codes_ts_1.ERROR_CODES.BAD_REQUEST) {
        super(Message, 400, Code, Details);
    }
}
exports.BadRequestError = BadRequestError;
class ValidationError extends AppError {
    constructor(Message = "Validation failed", Details = [], Code = Error_Codes_ts_1.ERROR_CODES.VALIDATION_FAILED) {
        super(Message, 400, Code, Details);
    }
}
exports.ValidationError = ValidationError;
class AuthRequiredError extends AppError {
    constructor(Message = "Authentication required", Details = [], Code = Error_Codes_ts_1.ERROR_CODES.AUTH_REQUIRED) {
        super(Message, 401, Code, Details);
    }
}
exports.AuthRequiredError = AuthRequiredError;
class AuthInvalidError extends AppError {
    constructor(Message = "Invalid credentials", Details = [], Code = Error_Codes_ts_1.ERROR_CODES.AUTH_INVALID) {
        super(Message, 401, Code, Details);
    }
}
exports.AuthInvalidError = AuthInvalidError;
class ForbiddenError extends AppError {
    constructor(Message = "Forbidden", Details = [], Code = Error_Codes_ts_1.ERROR_CODES.FORBIDDEN) {
        super(Message, 403, Code, Details);
    }
}
exports.ForbiddenError = ForbiddenError;
class NotFoundError extends AppError {
    constructor(Message, Details, Code) {
        super(Message, 404, Code, Details);
    }
}
exports.NotFoundError = NotFoundError;
class ConflictError extends AppError {
    constructor(Message = "Conflict", Details = [], Code = Error_Codes_ts_1.ERROR_CODES.CONFLICT) {
        super(Message, 409, Code, Details);
    }
}
exports.ConflictError = ConflictError;
class RateLimitedError extends AppError {
    RetryAfterSeconds;
    constructor(Message = "Too many requests", RetryAfterSeconds = null, Details = []) {
        super(Message, 429, Error_Codes_ts_1.ERROR_CODES.RATE_LIMITED, Details);
        this.RetryAfterSeconds = RetryAfterSeconds;
    }
}
exports.RateLimitedError = RateLimitedError;
class InternalError extends AppError {
    constructor(Message = "Internal server error", Details = []) {
        super(Message, 500, Error_Codes_ts_1.ERROR_CODES.INTERNAL_ERROR, Details);
    }
}
exports.InternalError = InternalError;
class ServiceUnavailableError extends AppError {
    RetryAfterSeconds;
    constructor(Message = "Service temporarily unavailable", Details = [], Code = Error_Codes_ts_1.ERROR_CODES.SERVICE_UNAVAILABLE, RetryAfterSeconds = null) {
        super(Message, 503, Code, Details);
        this.RetryAfterSeconds = RetryAfterSeconds;
    }
}
exports.ServiceUnavailableError = ServiceUnavailableError;
class UpstreamError extends AppError {
    Status;
    Body;
    Target;
    Attempts;
    constructor(Message, Code, Status, Body, Target, Attempts, Cause) {
        super(Message, Code === Error_Codes_ts_1.ERROR_CODES.UPSTREAM_TIMEOUT ? 504 : 502, Code, []);
        this.Status = Status;
        this.Body = Body;
        this.Target = Target;
        this.Attempts = Attempts;
        if (Cause !== undefined)
            this.cause = Cause;
    }
}
exports.UpstreamError = UpstreamError;
const IsAppError = (Value) => Value instanceof AppError;
exports.IsAppError = IsAppError;
