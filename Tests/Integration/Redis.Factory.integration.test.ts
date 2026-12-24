import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { CloseRedis, CreateDedicatedConnection, CreateRedisClient, PingRedis, PrefixedKey } from "../../Src/Redis/Index.ts";
import { BuildTestRedisUrl, CreateTestRedis, type TTestRedis } from "../../Src/Testing/Index.ts";

const ISOLATED_DB_INDEX = 15;

let Raw: TTestRedis;

describe("Redis.Factory", () => {
  beforeAll(async () => {
    Raw = await CreateTestRedis(ISOLATED_DB_INDEX);
  });

  afterAll(async () => {
    await Raw.Flush();
    await Raw.Close();
  });

  it("applies the key prefix and exposes it through PrefixedKey", async () => {
    const Client = CreateRedisClient({ Url: BuildTestRedisUrl(ISOLATED_DB_INDEX), KeyPrefix: "Svc:" });
    await Client.set("Hello", "World");
    expect(await Raw.Client.get("Svc:Hello")).toBe("World");
    expect(await Client.get("Hello")).toBe("World");
    expect(PrefixedKey(Client, "Stream")).toBe("Svc:Stream");
    expect(PrefixedKey(Raw.Client, "Stream")).toBe("Stream");
    await CloseRedis(Client);
    expect(Client.status).toBe("end");
    await CloseRedis(Client);
  });

  it("creates a dedicated connection on the same DB with the same prefix", async () => {
    const Client = CreateRedisClient({ Url: BuildTestRedisUrl(ISOLATED_DB_INDEX), KeyPrefix: "Svc:" });
    const Errors: unknown[] = [];
    const Dedicated = await CreateDedicatedConnection(Client, (ErrorInstance) => Errors.push(ErrorInstance));
    expect(Dedicated).not.toBe(Client);
    expect(Dedicated.status).toBe("ready");
    await Dedicated.set("FromDedicated", "1");
    expect(await Raw.Client.get("Svc:FromDedicated")).toBe("1");
    const Blocking = Dedicated.blpop("EmptyList", 0.3);
    expect(await Client.ping()).toBe("PONG");
    expect(await Blocking).toBeNull();
    Dedicated.disconnect(false);
    await CloseRedis(Client);
    expect(Errors).toEqual([]);
  });

  it("PingRedis reports up and down without throwing", async () => {
    expect(await PingRedis(Raw.Client)).toBe(true);
    const Down = CreateRedisClient({ Url: "redis://127.0.0.1:1/0", LazyConnect: true, MaxRetriesPerRequest: 0, Extra: { retryStrategy: () => null } });
    expect(await PingRedis(Down, 300)).toBe(false);
    Down.disconnect(false);
  });
});
