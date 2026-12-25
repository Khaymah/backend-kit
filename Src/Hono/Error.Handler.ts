import type { Context, ErrorHandler, NotFoundHandler as THonoNotFoundHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ERROR_CODES } from "../Errors/Error.Codes.ts";
import { CreateErrorMapper, MapClientStatusError, ToErrorBody } from "../Http/Error.Mapper.ts";
import type { TMappedError, TRequestInfo } from "../Http/Error.Mapper.ts";
import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";
import { GetRequestId } from "./Request.Id.ts";
import { SendError } from "./Response.ts";

type THttpError = Error & { status: number; getResponse: () => Response };

// IMPORTANT: no instanceof HTTPException here. The app may load hono as an ES module while this file loads its CommonJS build, and the two builds have different classes.
const IsHttpError = (Value: Error): Value is THttpError =>
  typeof (Value as { status?: unknown }).status === "number" && typeof (Value as { getResponse?: unknown }).getResponse === "function";

const MapHttpError = (ErrorInstance: THttpError, Request: TRequestInfo, Logger: ILogger): TMappedError => {
  const Carried = ErrorInstance.getResponse().headers;
  return MapClientStatusError(ErrorInstance.status, ErrorInstance.message, Request, Logger, {
    RetryAfter: Carried.get("Retry-After"),
    WwwAuthenticate: Carried.get("WWW-Authenticate"),
  });
};

const RequestInfoOf = (C: Context): TRequestInfo => ({
  Method: C.req.method,
  Path: C.req.path,
  RequestId: GetRequestId(C),
});

export const CreateErrorHandler = (Logger: ILogger = NOOP_LOGGER): ErrorHandler => {
  const MapError = CreateErrorMapper(Logger);

  return (ErrorInstance: Error, C: Context): Response => {
    const Request = RequestInfoOf(C);
    const Mapped = IsHttpError(ErrorInstance) ? MapHttpError(ErrorInstance, Request, Logger) : MapError(ErrorInstance, Request);
    return C.json(ToErrorBody(Mapped), Mapped.Status as ContentfulStatusCode, Mapped.Headers);
  };
};

export const NotFoundHandler: THonoNotFoundHandler = (C: Context): Response =>
  SendError(C, 404, ERROR_CODES.NOT_FOUND, "Route not found");
