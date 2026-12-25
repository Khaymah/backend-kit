import { Hono } from "hono";
import type { THealthCheck } from "../Http/Health.Checks.js";
import type { ILogger } from "../Logger/Logger.js";
export type THealthRouteOptions = {
    Path?: string;
    TimeoutMs?: number;
    Service?: string;
    Logger?: ILogger;
};
export declare const CreateHealthRoute: (Checks: Record<string, THealthCheck>, Options?: THealthRouteOptions) => Hono;
