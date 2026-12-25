import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { ValidationTargets } from "hono";
import { validator } from "hono-openapi";
import { ValidationError } from "../Errors/App.Errors.ts";

export const Validate = <TSchema extends StandardSchemaV1, TTarget extends keyof ValidationTargets>(
  Target: TTarget,
  Schema: TSchema,
) =>
  validator(Target, Schema, (Result) => {
    if (!Result.success) throw new ValidationError(`Invalid request ${String(Target)}`, [...Result.error]);
  });
