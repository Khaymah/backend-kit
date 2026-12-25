import type { Context, MiddlewareHandler } from "hono";
export declare const REQUEST_ID_VARIABLE = "RequestId";
export type TRequestIdVariables = {
    RequestId: string;
};
export type TRequestIdEnv = {
    Variables: TRequestIdVariables;
};
export declare const GetRequestId: (C: Context) => string;
export declare const RequestId: () => MiddlewareHandler;
