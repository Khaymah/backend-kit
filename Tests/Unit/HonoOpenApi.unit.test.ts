import { describe, expect, it } from "bun:test";
import { Hono } from "hono";
import { z } from "zod";
import { CreateErrorHandler, SendCreated, SendSuccess } from "../../Src/Hono/Index.ts";
import { MountApiDocs, SERVICE_KEY_SECURITY, Validate } from "../../Src/HonoOpenApi/Index.ts";
import { PaginationQuerySchema, ToOffset } from "../../Src/Http/Index.ts";

const ThingSchema = z.object({ Name: z.string().min(2), Count: z.number().int().positive() });
const JSON_HEADERS = { "Content-Type": "application/json" };

const BuildApp = (): Hono => {
  const App = new Hono();
  App.onError(CreateErrorHandler());
  App.post("/v1/things", Validate("json", ThingSchema), (C) => {
    const Body = C.req.valid("json");
    return SendCreated(C, { Name: Body.Name, Double: Body.Count * 2 });
  });
  App.get("/v1/page", Validate("query", PaginationQuerySchema), (C) => {
    const Query = C.req.valid("query");
    return SendSuccess(C, { ...Query, Offset: ToOffset(Query.Page, Query.Limit) });
  });
  return App;
};

describe("Validate with OpenAPI metadata", () => {
  const App = BuildApp();

  it("passes typed, parsed input to the handler", async () => {
    const Created = await App.request("/v1/things", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ Name: "Ab", Count: 3 }) });
    expect(Created.status).toBe(201);
    expect(((await Created.json()) as { Data: unknown }).Data).toEqual({ Name: "Ab", Double: 6 });
    const Page = await App.request("/v1/page?Page=3&Limit=10");
    expect(((await Page.json()) as { Data: unknown }).Data).toEqual({ Page: 3, Limit: 10, Offset: 20 });
  });

  it("answers invalid input with 400 VALIDATION_FAILED and field details", async () => {
    const Answer = await App.request("/v1/things", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ Name: "A" }) });
    expect(Answer.status).toBe(400);
    const Failure = ((await Answer.json()) as { Error: { Code: string; Message: string; Details: Array<{ Field: string; Code: string }> } }).Error;
    expect(Failure.Code).toBe("VALIDATION_FAILED");
    expect(Failure.Message).toBe("Invalid request json");
    expect(Failure.Details.map((Detail) => Detail.Field).sort()).toEqual(["Count", "Name"]);
    expect(Failure.Details.every((Detail) => Detail.Code.length > 0)).toBe(true);
    expect((await App.request("/v1/page?Limit=1000")).status).toBe(400);
  });

  it("supports a schema with an asynchronous check", async () => {
    const Async = new Hono();
    Async.onError(CreateErrorHandler());
    const Schema = z.object({ Name: z.string().refine(async (Value) => Value !== "taken", "Already taken") });
    Async.post("/names", Validate("json", Schema), (C) => SendCreated(C, C.req.valid("json")));

    const Taken = await Async.request("/names", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ Name: "taken" }) });
    expect(Taken.status).toBe(400);
    expect(((await Taken.json()) as { Error: { Code: string } }).Error.Code).toBe("VALIDATION_FAILED");
    const Free = await Async.request("/names", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ Name: "free" }) });
    expect(Free.status).toBe(201);
  });
});

describe("MountApiDocs", () => {
  it("serves the OpenAPI document with the service-key security schemes, and the reference page", async () => {
    const App = BuildApp();
    MountApiDocs(App, { Title: "TestService", Version: "1.2.3", ServerUrls: ["https://api.example.test"] });

    const Spec = (await (await App.request("/openapi.json")).json()) as {
      info: { title: string; version: string };
      servers: Array<{ url: string }>;
      paths: Record<string, { post?: { requestBody?: unknown } }>;
      components: { securitySchemes: Record<string, unknown> };
    };
    expect(Spec.info).toMatchObject({ title: "TestService", version: "1.2.3" });
    expect(Spec.servers).toEqual([{ url: "https://api.example.test" }]);
    expect(Object.keys(Spec.paths).sort()).toEqual(["/v1/page", "/v1/things"]);
    expect(Spec.paths["/v1/things"].post?.requestBody).toBeDefined();
    expect(Object.keys(Spec.components.securitySchemes).sort()).toEqual(["ServiceKeyBearer", "ServiceKeyHeader"]);
    expect(SERVICE_KEY_SECURITY).toEqual([{ ServiceKeyBearer: [] }, { ServiceKeyHeader: [] }]);

    const Docs = await App.request("/docs");
    expect(Docs.status).toBe(200);
    expect(await Docs.text()).toContain("/openapi.json");
  });

  it("points the page at the document under the application's base path", async () => {
    const App = new Hono().basePath("/v1");
    App.post("/things", Validate("json", ThingSchema), (C) => SendCreated(C, C.req.valid("json")));
    MountApiDocs(App, { Title: "TestService", Version: "1.0.0" });

    const Spec = (await (await App.request("/v1/openapi.json")).json()) as { paths: Record<string, unknown> };
    expect(Object.keys(Spec.paths)).toEqual(["/v1/things"]);
    const Page = await (await App.request("/v1/docs")).text();
    expect(Page).toContain("/v1/openapi.json");
  });

  it("serves the document and the page on custom paths", async () => {
    const App = BuildApp();
    MountApiDocs(App, { Title: "TestService", Version: "1.0.0", SpecPath: "/spec.json", DocsPath: "/reference" });
    expect((await App.request("/spec.json")).status).toBe(200);
    expect((await App.request("/reference")).status).toBe(200);
    expect((await App.request("/openapi.json")).status).toBe(404);
  });
});
