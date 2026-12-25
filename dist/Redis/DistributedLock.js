"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DistributedLock = exports.LockLostError = exports.LockTimeoutError = void 0;
const node_crypto_1 = require("node:crypto");
const Logger_ts_1 = require("../Logger/Logger.js");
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
const EXTEND_SCRIPT = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], tonumber(ARGV[2])) else return 0 end";
const GUARDED_SETEX_SCRIPT = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  redis.call('SETEX', KEYS[2], tonumber(ARGV[2]), ARGV[3])
  return 1
end
return 0
`;
class LockTimeoutError extends Error {
    constructor(Key) {
        super(`Timed out waiting for lock ${Key}`);
        this.name = "LockTimeoutError";
    }
}
exports.LockTimeoutError = LockTimeoutError;
class LockLostError extends Error {
    constructor(Key) {
        super(`Lock ${Key} is no longer held`);
        this.name = "LockLostError";
    }
}
exports.LockLostError = LockLostError;
const Sleep = (Ms) => new Promise((Resolve) => setTimeout(Resolve, Ms));
class DistributedLock {
    GetClient;
    Log;
    HeldLocks = new Map();
    constructor(Options) {
        const Client = Options.Client;
        this.GetClient = typeof Client === "function" ? Client : () => Client;
        this.Log = Options.Logger ?? Logger_ts_1.NOOP_LOGGER;
    }
    ClientFor(Handle) {
        return this.HeldLocks.get(Handle) ?? this.GetClient();
    }
    async Acquire(Key, Options) {
        const Client = this.GetClient();
        if (!Client) {
            throw new Error("Redis is not available for distributed locking");
        }
        const Token = (0, node_crypto_1.randomUUID)();
        const Deadline = Date.now() + Math.max(0, Options.WaitMs);
        let Backoff = 10;
        while (true) {
            const Fence = Number(await Client.eval(ACQUIRE_SCRIPT, 2, Key, `${Key}${FENCE_SUFFIX}`, Token, String(Options.TtlMs), String(FENCE_TTL_SECONDS)));
            if (Fence > 0) {
                const Handle = { Key, Token, Fence, Lost: false };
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
    async Extend(Handle, TtlMs) {
        const Client = this.ClientFor(Handle);
        if (!Client)
            return false;
        const Extended = Number(await Client.eval(EXTEND_SCRIPT, 1, Handle.Key, Handle.Token, String(TtlMs))) === 1;
        if (!Extended) {
            Handle.Lost = true;
        }
        return Extended;
    }
    async Release(Handle) {
        const Client = this.ClientFor(Handle);
        this.HeldLocks.delete(Handle);
        if (!Client)
            return;
        try {
            await Client.eval(RELEASE_SCRIPT, 1, Handle.Key, Handle.Token);
        }
        catch (ErrorInstance) {
            this.Log.Warn("Failed to release lock (it will expire on its own)", { Key: Handle.Key, Error: ErrorInstance });
        }
    }
    async GuardedSetEx(Handle, TargetKey, TtlSeconds, Value) {
        const Client = this.ClientFor(Handle);
        if (!Client) {
            throw new LockLostError(Handle.Key);
        }
        const Written = Number(await Client.eval(GUARDED_SETEX_SCRIPT, 2, Handle.Key, TargetKey, Handle.Token, String(TtlSeconds), Value));
        if (Written !== 1) {
            Handle.Lost = true;
            throw new LockLostError(Handle.Key);
        }
    }
    StartWatchdog(Handle, TtlMs, MaxHoldMs) {
        const StartedAt = Date.now();
        const Timer = setInterval(() => {
            if (Handle.Lost || Date.now() - StartedAt > MaxHoldMs) {
                clearInterval(Timer);
                if (!Handle.Lost) {
                    this.Log.Warn("Lock held past MaxHoldMs — renewal stopped, lease will expire", { Key: Handle.Key, MaxHoldMs });
                }
                return;
            }
            this.Extend(Handle, TtlMs).catch((ErrorInstance) => {
                this.Log.Warn("Lock renewal failed", { Key: Handle.Key, Error: ErrorInstance });
            });
        }, Math.max(20, Math.floor(TtlMs / 3)));
        Timer.unref?.();
        return () => clearInterval(Timer);
    }
    async WithLock(Key, Options, Callback) {
        const Handle = await this.Acquire(Key, Options);
        if (!Handle) {
            throw new LockTimeoutError(Key);
        }
        const StopWatchdog = this.StartWatchdog(Handle, Options.TtlMs, Options.MaxHoldMs ?? Options.TtlMs * 6);
        try {
            return await Callback(Handle);
        }
        finally {
            StopWatchdog();
            await this.Release(Handle);
        }
    }
    CountHeld() {
        return this.HeldLocks.size;
    }
    async ReleaseAll() {
        const Handles = [...this.HeldLocks.keys()];
        await Promise.allSettled(Handles.map((Handle) => this.Release(Handle)));
        if (Handles.length > 0) {
            this.Log.Info("Released distributed locks on shutdown", { Count: Handles.length });
        }
        return Handles.length;
    }
}
exports.DistributedLock = DistributedLock;
