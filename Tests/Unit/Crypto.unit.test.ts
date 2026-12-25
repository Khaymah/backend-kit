import { describe, expect, it } from "bun:test";
import { createHmac, randomBytes } from "node:crypto";
import {
  CreateCipher,
  Decrypt,
  DecryptionError,
  Encrypt,
  GenerateApiKey,
  HashApiKey,
  HmacSha256Hex,
  SafeCompare,
} from "../../Src/Crypto/Index.ts";

const KEY = randomBytes(32).toString("hex");
const OTHER_KEY = randomBytes(32).toString("hex");

describe("AES-256-GCM", () => {
  it("round-trips unicode text and uses a fresh IV every time", () => {
    const Plain = "sk-secret ✓ مفتاح سري";
    const First = Encrypt(Plain, KEY);
    const Second = Encrypt(Plain, KEY);
    expect(First).not.toBe(Second);
    expect(Decrypt(First, KEY)).toBe(Plain);
    expect(Decrypt(Second, Buffer.from(KEY, "hex"))).toBe(Plain);
  });

  it("CreateCipher binds a validated key", () => {
    const Cipher = CreateCipher(KEY);
    expect(Cipher.Decrypt(Cipher.Encrypt("hello"))).toBe("hello");
    expect(Cipher.Decrypt(Encrypt("cross", KEY))).toBe("cross");
    expect(() => CreateCipher("too-short")).toThrow("64 hex characters");
    expect(() => Encrypt("x", Buffer.alloc(16))).toThrow("32 bytes");
  });

  it("detects tampering, truncation and a wrong key", () => {
    const Payload = Buffer.from(Encrypt("amount=100", KEY), "base64");
    const Tampered = Buffer.from(Payload);
    Tampered[Tampered.length - 1] ^= 0x01;
    expect(() => Decrypt(Tampered.toString("base64"), KEY)).toThrow(DecryptionError);

    const TamperedTag = Buffer.from(Payload);
    TamperedTag[14] ^= 0xff;
    expect(() => Decrypt(TamperedTag.toString("base64"), KEY)).toThrow(DecryptionError);

    expect(() => Decrypt(Payload.subarray(0, 20).toString("base64"), KEY)).toThrow(DecryptionError);
    expect(() => Decrypt(Payload.toString("base64"), OTHER_KEY)).toThrow(DecryptionError);
  });
});

describe("HMAC, comparison and API keys", () => {
  it("computes HMAC-SHA256 hex like node:crypto", () => {
    const Expected = createHmac("sha256", "secret").update("payload").digest("hex");
    expect(HmacSha256Hex("secret", "payload")).toBe(Expected);
    expect(HmacSha256Hex("secret", new TextEncoder().encode("payload"))).toBe(Expected);
  });

  it("SafeCompare matches only identical strings, and never an empty one", () => {
    expect(SafeCompare("abc", "abc")).toBe(true);
    expect(SafeCompare("abc", "abd")).toBe(false);
    expect(SafeCompare("abc", "abcd")).toBe(false);
    expect(SafeCompare("", "")).toBe(false);
    expect(SafeCompare("", "abc")).toBe(false);
    expect(SafeCompare("abc", "")).toBe(false);
  });

  it("generates prefixed, unique keys and hashes them deterministically", () => {
    const Key = GenerateApiKey("psk_live");
    expect(Key).toMatch(/^psk_live_[A-Za-z0-9_-]{43}$/);
    expect(GenerateApiKey("psk")).not.toBe(GenerateApiKey("psk"));
    expect(HashApiKey(Key)).toMatch(/^[0-9a-f]{64}$/);
    expect(HashApiKey(Key)).toBe(HashApiKey(Key));
    expect(() => GenerateApiKey("bad prefix!")).toThrow();
  });
});
