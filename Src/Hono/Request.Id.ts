import type { Context, MiddlewareHandler } from "hono";
import { REQUEST_ID_HEADER, ResolveRequestId } from "../Http/Request.Id.ts";

export const REQUEST_ID_VARIABLE = "RequestId";

export type TRequestIdVariables = { RequestId: string };

export type TRequestIdEnv = { Variables: TRequestIdVariables };

export const GetRequestId = (C: Context): string => {
  const Existing: unknown = C.get(REQUEST_ID_VARIABLE);
  if (typeof Existing === "string") return Existing;
  const Resolved = ResolveRequestId(C.req.header(REQUEST_ID_HEADER));
  C.set(REQUEST_ID_VARIABLE, Resolved);
  return Resolved;
};

export const RequestId = (): MiddlewareHandler => async (C, Next) => {
  const Id = GetRequestId(C);
  try {
    await Next();
  } catch (Thrown: unknown) {
    throw Thrown instanceof Error ? Thrown : new Error("A value that is not an Error was thrown", { cause: Thrown });
  }
  C.header(REQUEST_ID_HEADER, Id);
};
