import type { ErrorHandler, NotFoundHandler as THonoNotFoundHandler } from "hono";
import type { ILogger } from "../Logger/Logger.mjs";
export declare const CreateErrorHandler: (Logger?: ILogger) => ErrorHandler;
export declare const NotFoundHandler: THonoNotFoundHandler;
