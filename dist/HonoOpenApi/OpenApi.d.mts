import type { Env, Hono, Schema } from "hono";
export type TApiDocsOptions = {
    Title: string;
    Version: string;
    Description?: string;
    SpecPath?: string;
    DocsPath?: string;
    ServerUrls?: string[];
};
export declare const SERVICE_KEY_SECURITY_SCHEMES: {
    ServiceKeyBearer: {
        type: "http";
        scheme: string;
        description: string;
    };
    ServiceKeyHeader: {
        type: "apiKey";
        in: "header";
        name: string;
        description: string;
    };
};
export declare const SERVICE_KEY_SECURITY: Array<Record<string, string[]>>;
export declare const MountApiDocs: <E extends Env, S extends Schema, P extends string>(App: Hono<E, S, P>, Options: TApiDocsOptions) => void;
