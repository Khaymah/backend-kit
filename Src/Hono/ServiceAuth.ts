import type { Context, MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";
import { CreateServiceAuthenticator } from "../Http/Service.Auth.ts";
import type { TServiceAuthOptions } from "../Http/Service.Auth.ts";
import type { TServiceClient } from "../Stores/ServiceClients.Store.ts";

export const SERVICE_CLIENT_VARIABLE = "ServiceClient";

export type TServiceAuthVariables = { ServiceClient: TServiceClient };

export type TServiceAuthEnv = { Variables: TServiceAuthVariables };

export const CreateServiceAuth = (
  Options: TServiceAuthOptions,
): ((...Scopes: string[]) => MiddlewareHandler<TServiceAuthEnv>) => {
  const Authenticate = CreateServiceAuthenticator(Options);

  return (...Scopes: string[]): MiddlewareHandler<TServiceAuthEnv> =>
    createMiddleware<TServiceAuthEnv>(async (C, Next) => {
      const Credentials = { Authorization: C.req.header("Authorization"), ApiKey: C.req.header("X-Api-Key") };
      C.set(SERVICE_CLIENT_VARIABLE, await Authenticate(Credentials, Scopes, C.req.path));
      await Next();
    });
};

export const GetServiceClient = (C: Context<TServiceAuthEnv>): TServiceClient => C.get(SERVICE_CLIENT_VARIABLE);
