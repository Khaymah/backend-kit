"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GetServiceClient = exports.CreateServiceAuth = exports.SERVICE_CLIENT_VARIABLE = void 0;
const factory_1 = require("hono/factory");
const Service_Auth_ts_1 = require("../Http/Service.Auth.js");
exports.SERVICE_CLIENT_VARIABLE = "ServiceClient";
const CreateServiceAuth = (Options) => {
    const Authenticate = (0, Service_Auth_ts_1.CreateServiceAuthenticator)(Options);
    return (...Scopes) => (0, factory_1.createMiddleware)(async (C, Next) => {
        const Credentials = { Authorization: C.req.header("Authorization"), ApiKey: C.req.header("X-Api-Key") };
        C.set(exports.SERVICE_CLIENT_VARIABLE, await Authenticate(Credentials, Scopes, C.req.path));
        await Next();
    });
};
exports.CreateServiceAuth = CreateServiceAuth;
const GetServiceClient = (C) => C.get(exports.SERVICE_CLIENT_VARIABLE);
exports.GetServiceClient = GetServiceClient;
