import { randomUUID } from "node:crypto";

export const REQUEST_ID_HEADER = "X-Request-Id";

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

export const ResolveRequestId = (Incoming?: string | null): string =>
  typeof Incoming === "string" && SAFE_REQUEST_ID.test(Incoming) ? Incoming : randomUUID();
