import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { Redis } from "ioredis";
import { uuidv7 } from "uuidv7";
import { DistributedLock, LockLostError, LockTimeoutError } from "../../Src/Redis/Index.ts";
import { CreateTestRedis, Sleep, type TTestRedis } from "../../Src/Testing/Index.ts";

const ISOLATED_DB_INDEX = 14;

let Harness: TTestRedis;
let Client: Redis;
let InstanceA: DistributedLock;
let InstanceB: DistributedLock;

describe("DistributedLock", () => {
  beforeAll(async () => {
    Harness = await CreateTestRedis(ISOLATED_DB_INDEX, { KeyPrefix: "LockTest:" });
    Client = Harness.Client;
    InstanceA = new DistributedLock({ Client });
    InstanceB = new DistributedLock({ Client: () => Client });
  });

  beforeEach(async () => {
    await Harness.Flush();
  });

  afterAll(async () => {
    await Harness.Close();
  });

  it("issues strictly increasing fencing tokens and never releases another holder's lock", async () => {
    const Key = `TestLock:${uuidv7()}`;
    const First = await InstanceA.Acquire(Key, { TtlMs: 100, WaitMs: 0 });
    expect(First).not.toBeNull();
    expect(await InstanceB.Acquire(Key, { TtlMs: 100, WaitMs: 0 })).toBeNull();

    await Sleep(150);
    const Second = await InstanceB.Acquire(Key, { TtlMs: 5_000, WaitMs: 0 });
    expect(Second?.Fence).toBeGreaterThan(First?.Fence ?? Number.MAX_SAFE_INTEGER);

    if (!First || !Second) throw new Error("locks not acquired");
    expect(await InstanceA.Extend(First, 5_000)).toBe(false);
    expect(First.Lost).toBe(true);
    await InstanceA.Release(First);
    expect(await Client.get(Key)).toBe(Second.Token);
    await expect(InstanceA.GuardedSetEx(First, `${Key}:Target`, 60, "stale")).rejects.toBeInstanceOf(LockLostError);
    expect(await Client.get(`${Key}:Target`)).toBeNull();

    await InstanceB.GuardedSetEx(Second, `${Key}:Target`, 60, "fresh");
    expect(await Client.get(`${Key}:Target`)).toBe("fresh");
    expect(await InstanceB.Extend(Second, 5_000)).toBe(true);
    await InstanceB.Release(Second);
    expect(await Client.get(Key)).toBeNull();
  });

  it("renews the lease while a long critical section runs (watchdog)", async () => {
    const Key = `TestLock:${uuidv7()}`;
    let ContendedDuringSection: unknown = "unset";
    await InstanceA.WithLock(Key, { TtlMs: 150, WaitMs: 0 }, async () => {
      await Sleep(450);
      ContendedDuringSection = await InstanceB.Acquire(Key, { TtlMs: 150, WaitMs: 0 });
    });
    expect(ContendedDuringSection).toBeNull();
    expect(await Client.get(Key)).toBeNull();
    expect(InstanceA.CountHeld()).toBe(0);
  });

  it("stops renewing after MaxHoldMs so a hung holder loses the lock", async () => {
    const Key = `TestLock:${uuidv7()}`;
    let TakenOver = false;
    await InstanceA.WithLock(Key, { TtlMs: 100, WaitMs: 0, MaxHoldMs: 120 }, async () => {
      await Sleep(400);
      const Other = await InstanceB.Acquire(Key, { TtlMs: 1_000, WaitMs: 0 });
      TakenOver = Other !== null;
      if (Other) await InstanceB.Release(Other);
    });
    expect(TakenOver).toBe(true);
  });

  it("waits while another instance holds the lock, then acquires it after release", async () => {
    const Key = `TestLock:${uuidv7()}`;
    const Held = await InstanceB.Acquire(Key, { TtlMs: 5_000, WaitMs: 0 });
    if (!Held) throw new Error("lock not acquired");

    let Done = false;
    const Pending = InstanceA.WithLock(Key, { TtlMs: 1_000, WaitMs: 3_000 }, async (Handle) => {
      Done = true;
      return Handle.Fence;
    });

    await Sleep(250);
    expect(Done).toBe(false);
    await InstanceB.Release(Held);
    const Fence = await Pending;
    expect(Done).toBe(true);
    expect(Fence).toBeGreaterThan(Held.Fence);
  });

  it("throws LockTimeoutError when the wait budget is exhausted", async () => {
    const Key = `TestLock:${uuidv7()}`;
    const Held = await InstanceB.Acquire(Key, { TtlMs: 5_000, WaitMs: 0 });
    const StartedAt = Date.now();
    await expect(InstanceA.WithLock(Key, { TtlMs: 1_000, WaitMs: 150 }, async () => "never")).rejects.toBeInstanceOf(LockTimeoutError);
    expect(Date.now() - StartedAt).toBeGreaterThanOrEqual(140);
    if (Held) await InstanceB.Release(Held);
  });

  it("serializes concurrent critical sections across instances without lost updates", async () => {
    const Key = `TestLock:${uuidv7()}`;
    const CounterKey = `${Key}:Counter`;
    await Promise.all(
      Array.from({ length: 25 }, (_Unused, Index) =>
        (Index % 2 === 0 ? InstanceA : InstanceB).WithLock(Key, { TtlMs: 2_000, WaitMs: 10_000 }, async (Handle) => {
          const Current = Number((await Client.get(CounterKey)) ?? "0");
          await Sleep(1);
          await (Index % 2 === 0 ? InstanceA : InstanceB).GuardedSetEx(Handle, CounterKey, 60, String(Current + 1));
        }),
      ),
    );
    expect(await Client.get(CounterKey)).toBe("25");
  });

  it("ReleaseAll releases every lock held by the instance (shutdown)", async () => {
    const Keys = [`TestLock:${uuidv7()}`, `TestLock:${uuidv7()}`];
    for (const Key of Keys) await InstanceA.Acquire(Key, { TtlMs: 10_000, WaitMs: 0 });
    expect(InstanceA.CountHeld()).toBe(2);
    expect(await InstanceA.ReleaseAll()).toBe(2);
    expect(InstanceA.CountHeld()).toBe(0);
    for (const Key of Keys) expect(await Client.get(Key)).toBeNull();
  });

  it("fails loudly when Redis is unavailable", async () => {
    const Unavailable = new DistributedLock({ Client: () => null });
    await expect(Unavailable.Acquire("x", { TtlMs: 100, WaitMs: 0 })).rejects.toThrow("not available");
  });
});
