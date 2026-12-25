import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { ValidationTargets } from "hono";
export declare const Validate: <TSchema extends StandardSchemaV1, TTarget extends keyof ValidationTargets>(Target: TTarget, Schema: TSchema) => import("hono").MiddlewareHandler<import("hono").Env, string, {
    in: (undefined extends StandardSchemaV1.InferInput<TSchema> ? true : false) extends true ? { [K in TTarget]?: ([StandardSchemaV1.InferInput<TSchema>] extends [ValidationTargets[K]] ? StandardSchemaV1.InferInput<TSchema> : import("hono/validator").InferInput<StandardSchemaV1.InferInput<TSchema>, K, import("hono/types").ParsedFormValue>) | undefined; } : { [K_1 in TTarget]: [StandardSchemaV1.InferInput<TSchema>] extends [ValidationTargets[K_1]] ? StandardSchemaV1.InferInput<TSchema> : import("hono/validator").InferInput<StandardSchemaV1.InferInput<TSchema>, K_1, import("hono/types").ParsedFormValue>; };
    out: { [K_2 in TTarget]: StandardSchemaV1.InferOutput<TSchema>; };
}>;
