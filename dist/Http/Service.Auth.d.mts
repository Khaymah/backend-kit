import type { ILogger } from "../Logger/Logger.mjs";
import type { TServiceClient } from "../Stores/ServiceClients.Store.mjs";
export type TServiceCredentials = {
    Authorization?: string | null;
    ApiKey?: string | null;
};
export type TServiceAuthOptions = {
    LookupByKeyHash: (KeyHash: string) => Promise<TServiceClient | null>;
    Logger?: ILogger;
};
export type TServiceAuthenticator = (Credentials: TServiceCredentials, Scopes: readonly string[], Path?: string) => Promise<TServiceClient>;
export declare const ExtractServiceKey: (Credentials: TServiceCredentials) => string | null;
export declare const FindMissingScopes: (Granted: readonly string[], Required: readonly string[]) => string[];
export declare const CreateServiceAuthenticator: (Options: TServiceAuthOptions) => TServiceAuthenticator;
