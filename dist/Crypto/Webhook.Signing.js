"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VerifyMetaSignature = exports.BuildWebhookHeaders = exports.VerifyWebhook = exports.InspectWebhookSignature = exports.SignWebhook = exports.NowSeconds = exports.WEBHOOK_DEFAULT_TOLERANCE_SECONDS = exports.WEBHOOK_EVENT_TYPE_HEADER = exports.WEBHOOK_EVENT_ID_HEADER = exports.WEBHOOK_SIGNATURE_HEADER = void 0;
const Crypto_Utils_ts_1 = require("./Crypto.Utils.js");
exports.WEBHOOK_SIGNATURE_HEADER = "X-Platform-Signature";
exports.WEBHOOK_EVENT_ID_HEADER = "X-Platform-Event-Id";
exports.WEBHOOK_EVENT_TYPE_HEADER = "X-Platform-Event-Type";
exports.WEBHOOK_DEFAULT_TOLERANCE_SECONDS = 300;
const NowSeconds = () => Math.floor(Date.now() / 1000);
exports.NowSeconds = NowSeconds;
const SignWebhook = (Secret, Body, TimestampSeconds = (0, exports.NowSeconds)()) => {
    const Timestamp = Math.floor(TimestampSeconds);
    return `t=${Timestamp},v1=${(0, Crypto_Utils_ts_1.HmacSha256Hex)(Secret, `${Timestamp}.${Body}`)}`;
};
exports.SignWebhook = SignWebhook;
const ParseSignatureHeader = (Header) => {
    let Timestamp = null;
    const Signatures = [];
    for (const Part of Header.split(",")) {
        const Separator = Part.indexOf("=");
        if (Separator <= 0)
            continue;
        const Key = Part.slice(0, Separator).trim();
        const Value = Part.slice(Separator + 1).trim();
        if (Key === "t" && /^\d{1,12}$/.test(Value))
            Timestamp = Number(Value);
        else if (Key === "v1" && /^[0-9a-f]{64}$/i.test(Value))
            Signatures.push(Value.toLowerCase());
    }
    return Timestamp === null || Signatures.length === 0 ? null : { Timestamp, Signatures };
};
const InspectWebhookSignature = (Secret, Body, Header, ToleranceSeconds = exports.WEBHOOK_DEFAULT_TOLERANCE_SECONDS, CurrentSeconds = (0, exports.NowSeconds)()) => {
    if (!Number.isFinite(ToleranceSeconds) || ToleranceSeconds < 0 || !Number.isFinite(CurrentSeconds)) {
        throw new RangeError("ToleranceSeconds must be a finite number that is zero or more, and CurrentSeconds a finite number");
    }
    if (!Header || Header.trim().length === 0)
        return { Valid: false, Reason: "MISSING" };
    const Parsed = ParseSignatureHeader(Header);
    if (!Parsed)
        return { Valid: false, Reason: "MALFORMED" };
    if (Math.abs(CurrentSeconds - Parsed.Timestamp) > ToleranceSeconds)
        return { Valid: false, Reason: "EXPIRED" };
    const Secrets = (Array.isArray(Secret) ? Secret : [Secret]).filter((Candidate) => Candidate.length > 0);
    for (const Candidate of Secrets) {
        const Expected = (0, Crypto_Utils_ts_1.HmacSha256Hex)(Candidate, `${Parsed.Timestamp}.${Body}`);
        if (Parsed.Signatures.some((Signature) => (0, Crypto_Utils_ts_1.SafeCompare)(Signature, Expected))) {
            return { Valid: true, TimestampSeconds: Parsed.Timestamp };
        }
    }
    return { Valid: false, Reason: "MISMATCH" };
};
exports.InspectWebhookSignature = InspectWebhookSignature;
const VerifyWebhook = (Secret, Body, Header, ToleranceSeconds = exports.WEBHOOK_DEFAULT_TOLERANCE_SECONDS, CurrentSeconds = (0, exports.NowSeconds)()) => (0, exports.InspectWebhookSignature)(Secret, Body, Header, ToleranceSeconds, CurrentSeconds).Valid;
exports.VerifyWebhook = VerifyWebhook;
const BuildWebhookHeaders = (Input) => ({
    "Content-Type": "application/json",
    [exports.WEBHOOK_EVENT_ID_HEADER]: Input.EventId,
    [exports.WEBHOOK_EVENT_TYPE_HEADER]: Input.EventType,
    [exports.WEBHOOK_SIGNATURE_HEADER]: (0, exports.SignWebhook)(Input.Secret, Input.Body, Input.TimestampSeconds),
});
exports.BuildWebhookHeaders = BuildWebhookHeaders;
const VerifyMetaSignature = (AppSecret, RawBody, XHubSignature256Header) => {
    if (!AppSecret || !XHubSignature256Header)
        return false;
    const Match = /^sha256=([0-9a-fA-F]{64})$/.exec(XHubSignature256Header.trim());
    if (!Match)
        return false;
    return (0, Crypto_Utils_ts_1.SafeCompare)(Match[1].toLowerCase(), (0, Crypto_Utils_ts_1.HmacSha256Hex)(AppSecret, RawBody));
};
exports.VerifyMetaSignature = VerifyMetaSignature;
