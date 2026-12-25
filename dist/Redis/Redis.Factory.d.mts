import { Redis, type RedisOptions } from "ioredis";
import type { ILogger } from "../Logger/Logger.mjs";
export type TRedisClientOptions = {
    Url: string;
    KeyPrefix?: string;
    ConnectionName?: string;
    LazyConnect?: boolean;
    MaxRetriesPerRequest?: number | null;
    Logger?: ILogger;
    Extra?: RedisOptions;
};
export type TDedicatedConnectionFactory = (Source: Redis, OnError: (ErrorInstance: unknown) => void) => Promise<Redis>;
export declare const CreateRedisClient: (Options: TRedisClientOptions) => Redis;
export declare const PrefixedKey: (Client: Redis, Key: string) => string;
export declare const CreateDedicatedConnection: TDedicatedConnectionFactory;
export declare const PingRedis: (Client: Redis, TimeoutMs?: number) => Promise<boolean>;
export declare const CloseRedis: (Client: Redis) => Promise<void>;
