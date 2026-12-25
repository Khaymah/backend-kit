import type { ErrorHandler, NotFoundHandler as THonoNotFoundHandler } from "hono";
import type { ILogger } from "../Logger/Logger.js";
export declare const CreateErrorHandler: (Logger?: ILogger) => ErrorHandler;
export declare const NotFoundHandler: THonoNotFoundHandler;
