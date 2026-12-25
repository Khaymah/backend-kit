"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateServiceAuthenticator = exports.FindMissingScopes = exports.ExtractServiceKey = void 0;
const Crypto_Utils_ts_1 = require("../Crypto/Crypto.Utils.js");
const App_Errors_ts_1 = require("../Errors/App.Errors.js");
const Logger_ts_1 = require("../Logger/Logger.js");
const ServiceClients_Store_ts_1 = require("../Stores/ServiceClients.Store.js");
const KEY_PATTERN = /^[A-Za-z0-9_\-.]{16,256}$/;
const BEARER_PATTERN = /^Bearer\s+(.+)$/i;
const ExtractServiceKey = (Credentials) => {
    const Match = Credentials.Authorization ? BEARER_PATTERN.exec(Credentials.Authorization.trim()) : null;
    if (Match)
        return Match[1].trim();
    const HeaderKey = Credentials.ApiKey?.trim() ?? "";
    return HeaderKey.length > 0 ? HeaderKey : null;
};
exports.ExtractServiceKey = ExtractServiceKey;
const ScopeCovers = (Granted, Required) => {
    if (Granted === "*" || Granted === Required)
        return true;
    return Granted.endsWith(":*") && Required.startsWith(Granted.slice(0, -1));
};
const FindMissingScopes = (Granted, Required) => Required.filter((Scope) => !Granted.some((Candidate) => ScopeCovers(Candidate, Scope)));
exports.FindMissingScopes = FindMissingScopes;
const CreateServiceAuthenticator = (Options) => {
    const Logger = Options.Logger ?? Logger_ts_1.NOOP_LOGGER;
    return async (Credentials, Scopes, Path = "") => {
        const Key = (0, exports.ExtractServiceKey)(Credentials);
        if (!Key)
            throw new App_Errors_ts_1.AuthRequiredError("Missing service API key", [{ Reason: "MISSING_KEY" }]);
        if (!KEY_PATTERN.test(Key)) {
            Logger.Warn("Malformed service API key rejected", { Path });
            throw new App_Errors_ts_1.AuthInvalidError("Invalid service API key", [{ Reason: "INVALID_KEY" }]);
        }
        let Client;
        try {
            Client = await Options.LookupByKeyHash((0, Crypto_Utils_ts_1.HashApiKey)(Key));
        }
        catch (ErrorInstance) {
            Logger.Error("Service client lookup failed", { Path, Error: ErrorInstance });
            throw new App_Errors_ts_1.ServiceUnavailableError("Authentication backend unavailable");
        }
        if (!Client || !Client.IsActive) {
            Logger.Warn("Unknown or inactive service API key", { KeyPrefix: Key.slice(0, ServiceClients_Store_ts_1.KEY_PREFIX_DISPLAY_LENGTH), Path });
            throw new App_Errors_ts_1.AuthInvalidError("Invalid service API key", [{ Reason: Client ? "INACTIVE_KEY" : "INVALID_KEY" }]);
        }
        const Missing = (0, exports.FindMissingScopes)(Client.Scopes, Scopes);
        if (Missing.length > 0) {
            Logger.Warn("Service client lacks scope", { Slug: Client.Slug, Missing, Path });
            throw new App_Errors_ts_1.ForbiddenError("Missing required scope", [{ MissingScopes: Missing }]);
        }
        return Client;
    };
};
exports.CreateServiceAuthenticator = CreateServiceAuthenticator;
