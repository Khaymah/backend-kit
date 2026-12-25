import type { TNotFoundCode } from "./Error.Codes.mjs";
export declare class AppError extends Error {
    StatusCode: number;
    Code: string;
    Details: unknown[];
    Source: string;
    constructor(Message: string, StatusCode: number, Code: string, Details?: unknown[]);
    private static DetectSource;
}
export declare class BadRequestError extends AppError {
    constructor(Message?: string, Details?: unknown[], Code?: string);
}
export declare class ValidationError extends AppError {
    constructor(Message?: string, Details?: unknown[], Code?: string);
}
export declare class AuthRequiredError extends AppError {
    constructor(Message?: string, Details?: unknown[], Code?: string);
}
export declare class AuthInvalidError extends AppError {
    constructor(Message?: string, Details?: unknown[], Code?: string);
}
export declare class ForbiddenError extends AppError {
    constructor(Message?: string, Details?: unknown[], Code?: string);
}
export declare class NotFoundError extends AppError {
    constructor(Message: string, Details: unknown[], Code: TNotFoundCode);
}
export declare class ConflictError extends AppError {
    constructor(Message?: string, Details?: unknown[], Code?: string);
}
export declare class RateLimitedError extends AppError {
    RetryAfterSeconds: number | null;
    constructor(Message?: string, RetryAfterSeconds?: number | null, Details?: unknown[]);
}
export declare class InternalError extends AppError {
    constructor(Message?: string, Details?: unknown[]);
}
export declare class ServiceUnavailableError extends AppError {
    RetryAfterSeconds: number | null;
    constructor(Message?: string, Details?: unknown[], Code?: string, RetryAfterSeconds?: number | null);
}
export declare class UpstreamError extends AppError {
    Status: number | null;
    Body: string;
    Target: string;
    Attempts: number;
    constructor(Message: string, Code: "UPSTREAM_ERROR" | "UPSTREAM_UNREACHABLE" | "UPSTREAM_TIMEOUT", Status: number | null, Body: string, Target: string, Attempts: number, Cause?: unknown);
}
export declare const IsAppError: (Value: unknown) => Value is AppError;
