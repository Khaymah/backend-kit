import type { ValidationTargets } from "hono";
import { validator } from "hono/validator";
import type { z } from "zod";
import { ValidationError } from "../Errors/App.Errors.ts";

export const Validate = <TSchema extends z.ZodType, TTarget extends keyof ValidationTargets>(Target: TTarget, Schema: TSchema) =>
  validator(Target, async (Value): Promise<z.output<TSchema>> => {
    const Result = await Schema.safeParseAsync(Value);
    if (!Result.success) throw new ValidationError(`Invalid request ${Target}`, Result.error.issues);
    return Result.data;
  });
