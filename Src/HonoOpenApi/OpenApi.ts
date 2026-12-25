import { Scalar } from "@scalar/hono-api-reference";
import type { Env, Hono, Schema } from "hono";
import { openAPIRouteHandler } from "hono-openapi";

export type TApiDocsOptions = {
  Title: string;
  Version: string;
  Description?: string;
  SpecPath?: string;
  DocsPath?: string;
  ServerUrls?: string[];
};

export const SERVICE_KEY_SECURITY_SCHEMES = {
  ServiceKeyBearer: {
    type: "http" as const,
    scheme: "bearer",
    description: "Service API key: `Authorization: Bearer <key>`",
  },
  ServiceKeyHeader: {
    type: "apiKey" as const,
    in: "header" as const,
    name: "X-Api-Key",
    description: "Service API key in the X-Api-Key header",
  },
};

export const SERVICE_KEY_SECURITY: Array<Record<string, string[]>> = [{ ServiceKeyBearer: [] }, { ServiceKeyHeader: [] }];

export const MountApiDocs = <E extends Env, S extends Schema, P extends string>(
  App: Hono<E, S, P>,
  Options: TApiDocsOptions,
): void => {
  const SpecPath = Options.SpecPath ?? "/openapi.json";
  const DocsPath = Options.DocsPath ?? "/docs";
  App.get(
    SpecPath,
    openAPIRouteHandler(App, {
      documentation: {
        info: { title: Options.Title, version: Options.Version, description: Options.Description },
        servers: (Options.ServerUrls ?? []).map((Url) => ({ url: Url })),
        components: { securitySchemes: SERVICE_KEY_SECURITY_SCHEMES },
      },
      exclude: [SpecPath, DocsPath],
    }),
  );
  App.get(
    DocsPath,
    Scalar((C) => {
      const Mounted = C.req.path.endsWith(DocsPath) ? C.req.path.slice(0, -DocsPath.length) : "";
      return { url: `${Mounted}${SpecPath}`, pageTitle: `${Options.Title} API` };
    }),
  );
};
