import { describe, expect, it } from "bun:test";
import { createHmac } from "node:crypto";
import {
  BuildWebhookHeaders,
  InspectWebhookSignature,
  SignWebhook,
  VerifyMetaSignature,
  VerifyWebhook,
  WEBHOOK_EVENT_ID_HEADER,
  WEBHOOK_SIGNATURE_HEADER,
} from "../../Src/Crypto/Index.ts";

const SECRET = "whsec_test_secret_value_0123456789";
const BODY = JSON.stringify({ EventId: "evt_1", Type: "message.received", Data: { Text: "مرحبا" } });
const NOW = 1_760_000_000;

describe("SignWebhook / VerifyWebhook", () => {
  it("produces t=<ts>,v1=<hex HMAC of '<ts>.<body>'>", () => {
    const Header = SignWebhook(SECRET, BODY, NOW);
    const Expected = createHmac("sha256", SECRET).update(`${NOW}.${BODY}`).digest("hex");
    expect(Header).toBe(`t=${NOW},v1=${Expected}`);
  });

  it("accepts a fresh, correct signature", () => {
    const Header = SignWebhook(SECRET, BODY, NOW);
    expect(VerifyWebhook(SECRET, BODY, Header, 300, NOW + 10)).toBe(true);
    expect(InspectWebhookSignature(SECRET, BODY, Header, 300, NOW)).toEqual({ Valid: true, TimestampSeconds: NOW });
  });

  it("rejects an expired or far-future timestamp", () => {
    const Header = SignWebhook(SECRET, BODY, NOW);
    expect(VerifyWebhook(SECRET, BODY, Header, 300, NOW + 301)).toBe(false);
    expect(InspectWebhookSignature(SECRET, BODY, Header, 300, NOW + 301)).toEqual({ Valid: false, Reason: "EXPIRED" });
    expect(VerifyWebhook(SECRET, BODY, Header, 300, NOW - 301)).toBe(false);
    expect(VerifyWebhook(SECRET, BODY, Header, 300, NOW + 300)).toBe(true);
  });

  it("refuses a tolerance or a clock value that would switch the expiry check off", () => {
    const Old = SignWebhook(SECRET, BODY, NOW - 86_400);
    for (const Tolerance of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(() => InspectWebhookSignature(SECRET, BODY, Old, Tolerance, NOW)).toThrow(RangeError);
      expect(() => VerifyWebhook(SECRET, BODY, Old, Tolerance, NOW)).toThrow(RangeError);
    }
    expect(() => VerifyWebhook(SECRET, BODY, Old, 300, Number.NaN)).toThrow(RangeError);
    expect(() => VerifyWebhook(SECRET, BODY, null, Number.NaN, NOW)).toThrow(RangeError);
    expect(VerifyWebhook(SECRET, BODY, SignWebhook(SECRET, BODY, NOW), 0, NOW)).toBe(true);
    expect(VerifyWebhook(SECRET, BODY, SignWebhook(SECRET, BODY, NOW), 0, NOW + 1)).toBe(false);
  });

  it("rejects a wrong secret and a tampered body or timestamp", () => {
    const Header = SignWebhook(SECRET, BODY, NOW);
    expect(InspectWebhookSignature("another-secret", BODY, Header, 300, NOW)).toEqual({ Valid: false, Reason: "MISMATCH" });
    expect(VerifyWebhook(SECRET, `${BODY} `, Header, 300, NOW)).toBe(false);
    const ShiftedTimestamp = Header.replace(`t=${NOW}`, `t=${NOW + 1}`);
    expect(VerifyWebhook(SECRET, BODY, ShiftedTimestamp, 300, NOW)).toBe(false);
  });

  it("supports secret rotation (several secrets or several v1 entries)", () => {
    const OldHeader = SignWebhook("old-secret", BODY, NOW);
    expect(VerifyWebhook(["new-secret", "old-secret"], BODY, OldHeader, 300, NOW)).toBe(true);
    const NewSignature = SignWebhook("new-secret", BODY, NOW).split("v1=")[1];
    expect(VerifyWebhook("new-secret", BODY, `${OldHeader},v1=${NewSignature}`, 300, NOW)).toBe(true);
  });

  it("rejects missing and malformed headers", () => {
    expect(InspectWebhookSignature(SECRET, BODY, undefined, 300, NOW)).toEqual({ Valid: false, Reason: "MISSING" });
    expect(InspectWebhookSignature(SECRET, BODY, "", 300, NOW)).toEqual({ Valid: false, Reason: "MISSING" });
    expect(InspectWebhookSignature(SECRET, BODY, "garbage", 300, NOW)).toEqual({ Valid: false, Reason: "MALFORMED" });
    expect(InspectWebhookSignature(SECRET, BODY, `t=${NOW}`, 300, NOW)).toEqual({ Valid: false, Reason: "MALFORMED" });
    expect(InspectWebhookSignature(SECRET, BODY, `t=abc,v1=${"0".repeat(64)}`, 300, NOW)).toEqual({ Valid: false, Reason: "MALFORMED" });
    expect(VerifyWebhook("", BODY, SignWebhook("", BODY, NOW), 300, NOW)).toBe(false);
  });

  it("BuildWebhookHeaders carries event id, type and a verifiable signature", () => {
    const Headers = BuildWebhookHeaders({ Secret: SECRET, EventId: "evt_1", EventType: "message.received", Body: BODY });
    expect(Headers[WEBHOOK_EVENT_ID_HEADER]).toBe("evt_1");
    expect(VerifyWebhook(SECRET, BODY, Headers[WEBHOOK_SIGNATURE_HEADER])).toBe(true);
  });
});

describe("VerifyMetaSignature", () => {
  const APP_SECRET = "meta-app-secret";
  const RAW = '{"object":"page","entry":[]}';
  const VALID = `sha256=${createHmac("sha256", APP_SECRET).update(RAW).digest("hex")}`;

  it("accepts the correct sha256=<hex> header for string and byte bodies", () => {
    expect(VerifyMetaSignature(APP_SECRET, RAW, VALID)).toBe(true);
    expect(VerifyMetaSignature(APP_SECRET, new TextEncoder().encode(RAW), VALID)).toBe(true);
    expect(VerifyMetaSignature(APP_SECRET, RAW, VALID.toUpperCase().replace("SHA256=", "sha256="))).toBe(true);
  });

  it("rejects a wrong secret, altered body, bad format or missing header", () => {
    expect(VerifyMetaSignature("wrong", RAW, VALID)).toBe(false);
    expect(VerifyMetaSignature(APP_SECRET, `${RAW} `, VALID)).toBe(false);
    expect(VerifyMetaSignature(APP_SECRET, RAW, VALID.replace("sha256=", "sha1="))).toBe(false);
    expect(VerifyMetaSignature(APP_SECRET, RAW, VALID.slice(0, -2))).toBe(false);
    expect(VerifyMetaSignature(APP_SECRET, RAW, null)).toBe(false);
    expect(VerifyMetaSignature("", RAW, VALID)).toBe(false);
  });
});
