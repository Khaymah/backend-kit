import { HashApiKey } from "../Crypto/Crypto.Utils.ts";
import { AuthInvalidError, AuthRequiredError, ForbiddenError, ServiceUnavailableError } from "../Errors/App.Errors.ts";
import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";
import { KEY_PREFIX_DISPLAY_LENGTH } from "../Stores/ServiceClients.Store.ts";
import type { TServiceClient } from "../Stores/ServiceClients.Store.ts";

const KEY_PATTERN = /^[A-Za-z0-9_\-.]{16,256}$/;
const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

export type TServiceCredentials = {
  Authorization?: string | null;
  ApiKey?: string | null;
};

export type TServiceAuthOptions = {
  LookupByKeyHash: (KeyHash: string) => Promise<TServiceClient | null>;
  Logger?: ILogger;
};

export type TServiceAuthenticator = (
  Credentials: TServiceCredentials,
  Scopes: readonly string[],
  Path?: string,
) => Promise<TServiceClient>;

export const ExtractServiceKey = (Credentials: TServiceCredentials): string | null => {
  const Match = Credentials.Authorization ? BEARER_PATTERN.exec(Credentials.Authorization.trim()) : null;
  if (Match) return Match[1].trim();
  const HeaderKey = Credentials.ApiKey?.trim() ?? "";
  return HeaderKey.length > 0 ? HeaderKey : null;
};

const ScopeCovers = (Granted: string, Required: string): boolean => {
  if (Granted === "*" || Granted === Required) return true;
  return Granted.endsWith(":*") && Required.startsWith(Granted.slice(0, -1));
};

export const FindMissingScopes = (Granted: readonly string[], Required: readonly string[]): string[] =>
  Required.filter((Scope) => !Granted.some((Candidate) => ScopeCovers(Candidate, Scope)));

export const CreateServiceAuthenticator = (Options: TServiceAuthOptions): TServiceAuthenticator => {
  const Logger = Options.Logger ?? NOOP_LOGGER;

  return async (Credentials, Scopes, Path = ""): Promise<TServiceClient> => {
    const Key = ExtractServiceKey(Credentials);
    if (!Key) throw new AuthRequiredError("Missing service API key", [{ Reason: "MISSING_KEY" }]);
    if (!KEY_PATTERN.test(Key)) {
      Logger.Warn("Malformed service API key rejected", { Path });
      throw new AuthInvalidError("Invalid service API key", [{ Reason: "INVALID_KEY" }]);
    }

    let Client: TServiceClient | null;
    try {
      Client = await Options.LookupByKeyHash(HashApiKey(Key));
    } catch (ErrorInstance: unknown) {
      Logger.Error("Service client lookup failed", { Path, Error: ErrorInstance });
      throw new ServiceUnavailableError("Authentication backend unavailable");
    }

    if (!Client || !Client.IsActive) {
      Logger.Warn("Unknown or inactive service API key", { KeyPrefix: Key.slice(0, KEY_PREFIX_DISPLAY_LENGTH), Path });
      throw new AuthInvalidError("Invalid service API key", [{ Reason: Client ? "INACTIVE_KEY" : "INVALID_KEY" }]);
    }

    const Missing = FindMissingScopes(Client.Scopes, Scopes);
    if (Missing.length > 0) {
      Logger.Warn("Service client lacks scope", { Slug: Client.Slug, Missing, Path });
      throw new ForbiddenError("Missing required scope", [{ MissingScopes: Missing }]);
    }

    return Client;
  };
};
