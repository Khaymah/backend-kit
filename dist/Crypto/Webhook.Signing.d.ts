export declare const WEBHOOK_SIGNATURE_HEADER = "X-Platform-Signature";
export declare const WEBHOOK_EVENT_ID_HEADER = "X-Platform-Event-Id";
export declare const WEBHOOK_EVENT_TYPE_HEADER = "X-Platform-Event-Type";
export declare const WEBHOOK_DEFAULT_TOLERANCE_SECONDS = 300;
export type TWebhookRejection = "MISSING" | "MALFORMED" | "EXPIRED" | "MISMATCH";
export type TWebhookVerification = {
    Valid: true;
    TimestampSeconds: number;
} | {
    Valid: false;
    Reason: TWebhookRejection;
};
export declare const NowSeconds: () => number;
export declare const SignWebhook: (Secret: string, Body: string, TimestampSeconds?: number) => string;
export declare const InspectWebhookSignature: (Secret: string | string[], Body: string, Header: string | null | undefined, ToleranceSeconds?: number, CurrentSeconds?: number) => TWebhookVerification;
export declare const VerifyWebhook: (Secret: string | string[], Body: string, Header: string | null | undefined, ToleranceSeconds?: number, CurrentSeconds?: number) => boolean;
export type TWebhookHeadersInput = {
    Secret: string;
    EventId: string;
    EventType: string;
    Body: string;
    TimestampSeconds?: number;
};
export declare const BuildWebhookHeaders: (Input: TWebhookHeadersInput) => Record<string, string>;
export declare const VerifyMetaSignature: (AppSecret: string, RawBody: string | Uint8Array, XHubSignature256Header: string | null | undefined) => boolean;
