import Redis, { type RedisOptions } from "ioredis";
import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";

const DEDICATED_CONNECTION_READY_TIMEOUT_MS = 5_000;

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

export const CreateRedisClient = (Options: TRedisClientOptions): Redis => {
  const Logger = Options.Logger ?? NOOP_LOGGER;
  const Client = new Redis(Options.Url, {
    keyPrefix: Options.KeyPrefix,
    connectionName: Options.ConnectionName,
    lazyConnect: Options.LazyConnect ?? false,
    maxRetriesPerRequest: Options.MaxRetriesPerRequest === undefined ? 3 : Options.MaxRetriesPerRequest,
    retryStrategy: (Times: number) => Math.min(Times * 50, 2_000),
    ...Options.Extra,
  });
  Client.on("error", (ErrorInstance: unknown) => {
    Logger.Warn("Redis connection error", { Error: ErrorInstance instanceof Error ? ErrorInstance.message : String(ErrorInstance) });
  });
  return Client;
};

export const PrefixedKey = (Client: Redis, Key: string): string => `${Client.options.keyPrefix ?? ""}${Key}`;

const WaitForReady = (Connection: Redis): Promise<void> =>
  new Promise<void>((Resolve, Reject) => {
    const Timer = setTimeout(() => {
      Cleanup();
      Reject(new Error("Dedicated Redis connection was not ready in time"));
    }, DEDICATED_CONNECTION_READY_TIMEOUT_MS);

    const OnReady = (): void => {
      Cleanup();
      Resolve();
    };
    const OnError = (ErrorInstance: unknown): void => {
      Cleanup();
      Reject(ErrorInstance instanceof Error ? ErrorInstance : new Error(String(ErrorInstance)));
    };
    const Cleanup = (): void => {
      clearTimeout(Timer);
      Connection.off("ready", OnReady);
      Connection.off("error", OnError);
    };

    Connection.once("ready", OnReady);
    Connection.once("error", OnError);
  });

export const CreateDedicatedConnection: TDedicatedConnectionFactory = async (Source, OnError) => {
  const Connection = Source.duplicate();
  Connection.on("error", OnError);
  if (Connection.status === "wait") {
    await Connection.connect();
    return Connection;
  }
  if (Connection.status !== "ready") {
    await WaitForReady(Connection);
  }
  return Connection;
};

export const PingRedis = async (Client: Redis, TimeoutMs: number = 1_000): Promise<boolean> => {
  let Timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const Timeout = new Promise<string>((Resolve) => {
      Timer = setTimeout(() => Resolve("TIMEOUT"), TimeoutMs);
    });
    const Reply = await Promise.race([Client.ping(), Timeout]);
    return Reply === "PONG";
  } catch {
    return false;
  } finally {
    if (Timer) clearTimeout(Timer);
  }
};

export const CloseRedis = async (Client: Redis): Promise<void> => {
  if (Client.status === "end") return;
  let Timer: ReturnType<typeof setTimeout> | null = null;
  const Ended = new Promise<void>((Resolve) => {
    Client.once("end", () => Resolve());
    Timer = setTimeout(Resolve, 1_000);
  });
  try {
    await Client.quit();
  } catch {
    Client.disconnect(false);
  }
  await Ended;
  if (Timer) clearTimeout(Timer);
};
