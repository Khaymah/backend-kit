import { randomUUID } from "node:crypto";
import type { Redis } from "ioredis";
import type { ILogger } from "../Logger/Logger.ts";
import { NOOP_LOGGER } from "../Logger/Logger.ts";

const FENCE_SUFFIX = ":Fence";
const FENCE_TTL_SECONDS = 7 * 24 * 60 * 60;

const ACQUIRE_SCRIPT = `
if redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PX', tonumber(ARGV[2])) then
  local fence = redis.call('INCR', KEYS[2])
  redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
  return fence
end
return 0
`;
const RELEASE_SCRIPT = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";
const EXTEND_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], tonumber(ARGV[2])) else return 0 end";
const GUARDED_SETEX_SCRIPT = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  redis.call('SETEX', KEYS[2], tonumber(ARGV[2]), ARGV[3])
  return 1
end
return 0
`;

export type TLockHandle = {
  Key: string;
  Token: string;
  Fence: number;
  Lost: boolean;
};

export type TAcquireLockOptions = {
  TtlMs: number;
  WaitMs: number;
};

export type TWithLockOptions = TAcquireLockOptions & {
  MaxHoldMs?: number;
};

export type TDistributedLockOptions = {
  Client: Redis | (() => Redis | null);
  Logger?: ILogger;
};

export class LockTimeoutError extends Error {
  constructor(Key: string) {
    super(`Timed out waiting for lock ${Key}`);
    this.name = "LockTimeoutError";
  }
}

export class LockLostError extends Error {
  constructor(Key: string) {
    super(`Lock ${Key} is no longer held`);
    this.name = "LockLostError";
  }
}

const Sleep = (Ms: number): Promise<void> => new Promise((Resolve) => setTimeout(Resolve, Ms));

export class DistributedLock {
  private readonly GetClient: () => Redis | null;
  private readonly Log: ILogger;
  private readonly HeldLocks: Map<TLockHandle, Redis> = new Map();

  constructor(Options: TDistributedLockOptions) {
    const Client = Options.Client;
    this.GetClient = typeof Client === "function" ? Client : (): Redis => Client;
    this.Log = Options.Logger ?? NOOP_LOGGER;
  }

  private ClientFor(Handle: TLockHandle): Redis | null {
    return this.HeldLocks.get(Handle) ?? this.GetClient();
  }

  async Acquire(Key: string, Options: TAcquireLockOptions): Promise<TLockHandle | null> {
    const Client = this.GetClient();
    if (!Client) {
      throw new Error("Redis is not available for distributed locking");
    }

    const Token = randomUUID();
    const Deadline = Date.now() + Math.max(0, Options.WaitMs);
    let Backoff = 10;

    while (true) {
      const Fence = Number(
        await Client.eval(ACQUIRE_SCRIPT, 2, Key, `${Key}${FENCE_SUFFIX}`, Token, String(Options.TtlMs), String(FENCE_TTL_SECONDS)),
      );
      if (Fence > 0) {
        const Handle: TLockHandle = { Key, Token, Fence, Lost: false };
        this.HeldLocks.set(Handle, Client);
        return Handle;
      }
      if (Date.now() >= Deadline) {
        return null;
      }
      await Sleep(Math.min(Backoff, Math.max(1, Deadline - Date.now())) + Math.floor(Math.random() * 10));
      Backoff = Math.min(Backoff * 2, 200);
    }
  }

  async Extend(Handle: TLockHandle, TtlMs: number): Promise<boolean> {
    const Client = this.ClientFor(Handle);
    if (!Client) return false;
    const Extended = Number(await Client.eval(EXTEND_SCRIPT, 1, Handle.Key, Handle.Token, String(TtlMs))) === 1;
    if (!Extended) {
      Handle.Lost = true;
    }
    return Extended;
  }

  async Release(Handle: TLockHandle): Promise<void> {
    const Client = this.ClientFor(Handle);
    this.HeldLocks.delete(Handle);
    if (!Client) return;
    try {
      await Client.eval(RELEASE_SCRIPT, 1, Handle.Key, Handle.Token);
    } catch (ErrorInstance: unknown) {
      this.Log.Warn("Failed to release lock (it will expire on its own)", { Key: Handle.Key, Error: ErrorInstance });
    }
  }

  async GuardedSetEx(Handle: TLockHandle, TargetKey: string, TtlSeconds: number, Value: string): Promise<void> {
    const Client = this.ClientFor(Handle);
    if (!Client) {
      throw new LockLostError(Handle.Key);
    }
    const Written = Number(
      await Client.eval(GUARDED_SETEX_SCRIPT, 2, Handle.Key, TargetKey, Handle.Token, String(TtlSeconds), Value),
    );
    if (Written !== 1) {
      Handle.Lost = true;
      throw new LockLostError(Handle.Key);
    }
  }

  StartWatchdog(Handle: TLockHandle, TtlMs: number, MaxHoldMs: number): () => void {
    const StartedAt = Date.now();
    const Timer = setInterval(() => {
      if (Handle.Lost || Date.now() - StartedAt > MaxHoldMs) {
        clearInterval(Timer);
        if (!Handle.Lost) {
          this.Log.Warn("Lock held past MaxHoldMs — renewal stopped, lease will expire", { Key: Handle.Key, MaxHoldMs });
        }
        return;
      }
      this.Extend(Handle, TtlMs).catch((ErrorInstance: unknown) => {
        this.Log.Warn("Lock renewal failed", { Key: Handle.Key, Error: ErrorInstance });
      });
    }, Math.max(20, Math.floor(TtlMs / 3)));
    Timer.unref?.();
    return () => clearInterval(Timer);
  }

  async WithLock<T>(Key: string, Options: TWithLockOptions, Callback: (Handle: TLockHandle) => Promise<T>): Promise<T> {
    const Handle = await this.Acquire(Key, Options);
    if (!Handle) {
      throw new LockTimeoutError(Key);
    }
    const StopWatchdog = this.StartWatchdog(Handle, Options.TtlMs, Options.MaxHoldMs ?? Options.TtlMs * 6);
    try {
      return await Callback(Handle);
    } finally {
      StopWatchdog();
      await this.Release(Handle);
    }
  }

  CountHeld(): number {
    return this.HeldLocks.size;
  }

  async ReleaseAll(): Promise<number> {
    const Handles = [...this.HeldLocks.keys()];
    await Promise.allSettled(Handles.map((Handle) => this.Release(Handle)));
    if (Handles.length > 0) {
      this.Log.Info("Released distributed locks on shutdown", { Count: Handles.length });
    }
    return Handles.length;
  }
}
