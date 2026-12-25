import { describe, expect, it } from "bun:test";
import { HashApiKey } from "../../Src/Crypto/Index.ts";
import { CreateServiceClientKey, KEY_PREFIX_DISPLAY_LENGTH, SERVICE_KEY_PREFIX } from "../../Src/Stores/Index.ts";

describe("CreateServiceClientKey", () => {
  it("returns the key, its hash and the display prefix", () => {
    const Generated = CreateServiceClientKey();
    expect(Generated.Key.startsWith(`${SERVICE_KEY_PREFIX}_`)).toBe(true);
    expect(Generated.KeyHash).toBe(HashApiKey(Generated.Key));
    expect(Generated.KeyPrefix).toBe(Generated.Key.slice(0, KEY_PREFIX_DISPLAY_LENGTH));
    expect(Generated.KeyHash).not.toContain(Generated.Key);
  });

  it("uses the given prefix and never repeats a key", () => {
    const First = CreateServiceClientKey("svc");
    const Second = CreateServiceClientKey("svc");
    expect(First.Key.startsWith("svc_")).toBe(true);
    expect(First.Key).not.toBe(Second.Key);
    expect(First.KeyHash).not.toBe(Second.KeyHash);
  });
});
