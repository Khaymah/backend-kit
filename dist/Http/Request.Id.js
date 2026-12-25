"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResolveRequestId = exports.REQUEST_ID_HEADER = void 0;
const node_crypto_1 = require("node:crypto");
exports.REQUEST_ID_HEADER = "X-Request-Id";
const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;
const ResolveRequestId = (Incoming) => typeof Incoming === "string" && SAFE_REQUEST_ID.test(Incoming) ? Incoming : (0, node_crypto_1.randomUUID)();
exports.ResolveRequestId = ResolveRequestId;
