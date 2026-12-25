"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MountApiDocs = exports.SERVICE_KEY_SECURITY = exports.SERVICE_KEY_SECURITY_SCHEMES = void 0;
const hono_api_reference_1 = require("@scalar/hono-api-reference");
const hono_openapi_1 = require("hono-openapi");
exports.SERVICE_KEY_SECURITY_SCHEMES = {
    ServiceKeyBearer: {
        type: "http",
        scheme: "bearer",
        description: "Service API key: `Authorization: Bearer <key>`",
    },
    ServiceKeyHeader: {
        type: "apiKey",
        in: "header",
        name: "X-Api-Key",
        description: "Service API key in the X-Api-Key header",
    },
};
exports.SERVICE_KEY_SECURITY = [{ ServiceKeyBearer: [] }, { ServiceKeyHeader: [] }];
const MountApiDocs = (App, Options) => {
    const SpecPath = Options.SpecPath ?? "/openapi.json";
    const DocsPath = Options.DocsPath ?? "/docs";
    App.get(SpecPath, (0, hono_openapi_1.openAPIRouteHandler)(App, {
        documentation: {
            info: { title: Options.Title, version: Options.Version, description: Options.Description },
            servers: (Options.ServerUrls ?? []).map((Url) => ({ url: Url })),
            components: { securitySchemes: exports.SERVICE_KEY_SECURITY_SCHEMES },
        },
        exclude: [SpecPath, DocsPath],
    }));
    App.get(DocsPath, (0, hono_api_reference_1.Scalar)((C) => {
        const Mounted = C.req.path.endsWith(DocsPath) ? C.req.path.slice(0, -DocsPath.length) : "";
        return { url: `${Mounted}${SpecPath}`, pageTitle: `${Options.Title} API` };
    }));
};
exports.MountApiDocs = MountApiDocs;
