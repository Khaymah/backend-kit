import type { Redis } from "ioredis";
export declare const DEFAULT_TEST_REDIS_URL = "redis://127.0.0.1:6379";
export type TTestRedisOptions = {
    KeyPrefix?: string;
};
export type TTestRedis = {
    Client: Redis;
    Url: string;
    DbIndex: number;
    Flush: () => Promise<void>;
    Close: () => Promise<void>;
};
export declare const BuildTestRedisUrl: (DbIndex: number) => string;
export declare const CreateTestRedis: (DbIndex: number, Options?: TTestRedisOptions) => Promise<TTestRedis>;
