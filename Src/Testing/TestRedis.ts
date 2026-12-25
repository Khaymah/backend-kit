import type { Redis } from "ioredis";
import { CloseRedis, CreateRedisClient } from "../Redis/Redis.Factory.ts";

export const DEFAULT_TEST_REDIS_URL = "redis://127.0.0.1:6379";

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

export const BuildTestRedisUrl = (DbIndex: number): string => {
  const Parsed = new URL(process.env.TEST_REDIS_URL ?? DEFAULT_TEST_REDIS_URL);
  Parsed.pathname = `/${DbIndex}`;
  return Parsed.toString();
};

export const CreateTestRedis = async (DbIndex: number, Options: TTestRedisOptions = {}): Promise<TTestRedis> => {
  if (!Number.isInteger(DbIndex) || DbIndex < 0 || DbIndex > 15) {
    throw new Error(`Invalid Redis DB index ${DbIndex} (0-15)`);
  }
  const Url = BuildTestRedisUrl(DbIndex);
  const Client = CreateRedisClient({ Url, KeyPrefix: Options.KeyPrefix, LazyConnect: true, MaxRetriesPerRequest: 1 });
  await Client.connect();
  await Client.flushdb();
  return {
    Client,
    Url,
    DbIndex,
    Flush: async (): Promise<void> => {
      await Client.flushdb();
    },
    Close: () => CloseRedis(Client),
  };
};
