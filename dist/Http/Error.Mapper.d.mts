import type { ILogger } from "../Logger/Logger.mjs";
import type { TApiErrorResponse } from "./Contract.mjs";
export declare const DEFAULT_RETRY_AFTER_SECONDS = 5;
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
export declare const MapClientStatusToCode: (Status: number) => string;
export declare const CreateErrorMapper: (Logger?: ILogger) => TErrorMapper;
export declare const MapClientStatusError: (Status: number, Message: string, Request: TRequestInfo, Logger?: ILogger, Carried?: TCarriedHeaders) => TMappedError;
export declare const ToErrorBody: (Mapped: TMappedError) => TApiErrorResponse;
