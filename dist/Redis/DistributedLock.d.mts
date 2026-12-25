import type { Redis } from "ioredis";
import type { ILogger } from "../Logger/Logger.mjs";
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
export declare class LockTimeoutError extends Error {
    constructor(Key: string);
}
export declare class LockLostError extends Error {
    constructor(Key: string);
}
export declare class DistributedLock {
    private readonly GetClient;
    private readonly Log;
    private readonly HeldLocks;
    constructor(Options: TDistributedLockOptions);
    private ClientFor;
    Acquire(Key: string, Options: TAcquireLockOptions): Promise<TLockHandle | null>;
    Extend(Handle: TLockHandle, TtlMs: number): Promise<boolean>;
    Release(Handle: TLockHandle): Promise<void>;
    GuardedSetEx(Handle: TLockHandle, TargetKey: string, TtlSeconds: number, Value: string): Promise<void>;
    StartWatchdog(Handle: TLockHandle, TtlMs: number, MaxHoldMs: number): () => void;
    WithLock<T>(Key: string, Options: TWithLockOptions, Callback: (Handle: TLockHandle) => Promise<T>): Promise<T>;
    CountHeld(): number;
    ReleaseAll(): Promise<number>;
}
