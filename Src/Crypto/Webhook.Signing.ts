import { HmacSha256Hex, SafeCompare } from "./Crypto.Utils.ts";

export const WEBHOOK_SIGNATURE_HEADER = "X-Platform-Signature";
export const WEBHOOK_EVENT_ID_HEADER = "X-Platform-Event-Id";
export const WEBHOOK_EVENT_TYPE_HEADER = "X-Platform-Event-Type";
export const WEBHOOK_DEFAULT_TOLERANCE_SECONDS = 300;

export type TWebhookRejection = "MISSING" | "MALFORMED" | "EXPIRED" | "MISMATCH";

export type TWebhookVerification =
  | { Valid: true; TimestampSeconds: number }
  | { Valid: false; Reason: TWebhookRejection };

export const NowSeconds = (): number => Math.floor(Date.now() / 1000);

export const SignWebhook = (Secret: string, Body: string, TimestampSeconds: number = NowSeconds()): string => {
  const Timestamp = Math.floor(TimestampSeconds);
  return `t=${Timestamp},v1=${HmacSha256Hex(Secret, `${Timestamp}.${Body}`)}`;
};

const ParseSignatureHeader = (Header: string): { Timestamp: number; Signatures: string[] } | null => {
  let Timestamp: number | null = null;
  const Signatures: string[] = [];
  for (const Part of Header.split(",")) {
    const Separator = Part.indexOf("=");
    if (Separator <= 0) continue;
    const Key = Part.slice(0, Separator).trim();
    const Value = Part.slice(Separator + 1).trim();
    if (Key === "t" && /^\d{1,12}$/.test(Value)) Timestamp = Number(Value);
    else if (Key === "v1" && /^[0-9a-f]{64}$/i.test(Value)) Signatures.push(Value.toLowerCase());
  }
  return Timestamp === null || Signatures.length === 0 ? null : { Timestamp, Signatures };
};

export const InspectWebhookSignature = (
  Secret: string | string[],
  Body: string,
  Header: string | null | undefined,
  ToleranceSeconds: number = WEBHOOK_DEFAULT_TOLERANCE_SECONDS,
  CurrentSeconds: number = NowSeconds(),
): TWebhookVerification => {
  if (!Number.isFinite(ToleranceSeconds) || ToleranceSeconds < 0 || !Number.isFinite(CurrentSeconds)) {
    throw new RangeError("ToleranceSeconds must be a finite number that is zero or more, and CurrentSeconds a finite number");
  }
  if (!Header || Header.trim().length === 0) return { Valid: false, Reason: "MISSING" };
  const Parsed = ParseSignatureHeader(Header);
  if (!Parsed) return { Valid: false, Reason: "MALFORMED" };
  if (Math.abs(CurrentSeconds - Parsed.Timestamp) > ToleranceSeconds) return { Valid: false, Reason: "EXPIRED" };

  const Secrets = (Array.isArray(Secret) ? Secret : [Secret]).filter((Candidate) => Candidate.length > 0);
  for (const Candidate of Secrets) {
    const Expected = HmacSha256Hex(Candidate, `${Parsed.Timestamp}.${Body}`);
    if (Parsed.Signatures.some((Signature) => SafeCompare(Signature, Expected))) {
      return { Valid: true, TimestampSeconds: Parsed.Timestamp };
    }
  }
  return { Valid: false, Reason: "MISMATCH" };
};

export const VerifyWebhook = (
  Secret: string | string[],
  Body: string,
  Header: string | null | undefined,
  ToleranceSeconds: number = WEBHOOK_DEFAULT_TOLERANCE_SECONDS,
  CurrentSeconds: number = NowSeconds(),
): boolean => InspectWebhookSignature(Secret, Body, Header, ToleranceSeconds, CurrentSeconds).Valid;

export type TWebhookHeadersInput = {
  Secret: string;
  EventId: string;
  EventType: string;
  Body: string;
  TimestampSeconds?: number;
};

export const BuildWebhookHeaders = (Input: TWebhookHeadersInput): Record<string, string> => ({
  "Content-Type": "application/json",
  [WEBHOOK_EVENT_ID_HEADER]: Input.EventId,
  [WEBHOOK_EVENT_TYPE_HEADER]: Input.EventType,
  [WEBHOOK_SIGNATURE_HEADER]: SignWebhook(Input.Secret, Input.Body, Input.TimestampSeconds),
});

export const VerifyMetaSignature = (
  AppSecret: string,
  RawBody: string | Uint8Array,
  XHubSignature256Header: string | null | undefined,
): boolean => {
  if (!AppSecret || !XHubSignature256Header) return false;
  const Match = /^sha256=([0-9a-fA-F]{64})$/.exec(XHubSignature256Header.trim());
  if (!Match) return false;
  return SafeCompare(Match[1].toLowerCase(), HmacSha256Hex(AppSecret, RawBody));
};
