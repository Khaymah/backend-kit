"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateServiceClientKey = exports.KEY_PREFIX_DISPLAY_LENGTH = exports.SERVICE_KEY_PREFIX = void 0;
const Crypto_Utils_ts_1 = require("../Crypto/Crypto.Utils.js");
exports.SERVICE_KEY_PREFIX = "psk";
exports.KEY_PREFIX_DISPLAY_LENGTH = 12;
const CreateServiceClientKey = (Prefix = exports.SERVICE_KEY_PREFIX) => {
    const Key = (0, Crypto_Utils_ts_1.GenerateApiKey)(Prefix);
    return { Key, KeyHash: (0, Crypto_Utils_ts_1.HashApiKey)(Key), KeyPrefix: Key.slice(0, exports.KEY_PREFIX_DISPLAY_LENGTH) };
};
exports.CreateServiceClientKey = CreateServiceClientKey;
