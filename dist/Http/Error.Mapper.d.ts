import type { ILogger } from "../Logger/Logger.js";
import type { TApiErrorResponse } from "./Contract.js";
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
export declare const MapClientStatusToCode: (Status: number) => string;
export declare const CreateErrorMapper: (Logger?: ILogger) => TErrorMapper;
export declare const MapClientStatusError: (Status: number, Message: string, Request: TRequestInfo, Logger?: ILogger) => TMappedError;
export declare const ToErrorBody: (Mapped: TMappedError) => TApiErrorResponse;
