import type { Context, MiddlewareHandler } from "hono";
import type { TServiceAuthOptions } from "../Http/Service.Auth.mjs";
import type { TServiceClient } from "../Stores/ServiceClients.Store.mjs";
export declare const SERVICE_CLIENT_VARIABLE = "ServiceClient";
export type TServiceAuthVariables = {
    ServiceClient: TServiceClient;
};
export type TServiceAuthEnv = {
    Variables: TServiceAuthVariables;
};
export declare const CreateServiceAuth: (Options: TServiceAuthOptions) => ((...Scopes: string[]) => MiddlewareHandler<TServiceAuthEnv>);
export declare const GetServiceClient: (C: Context<TServiceAuthEnv>) => TServiceClient;
