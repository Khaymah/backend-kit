"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GenerateRandomString = exports.GenerateApiKey = exports.HashApiKey = exports.SafeCompare = exports.Sha256Hex = exports.HmacSha256Hex = exports.CreateCipher = exports.Decrypt = exports.Encrypt = exports.ToKeyBuffer = exports.DecryptionError = void 0;
const node_crypto_1 = require("node:crypto");
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;
class DecryptionError extends Error {
    constructor(Cause) {
        super("Unable to decrypt value (wrong key or tampered data)");
        this.name = "DecryptionError";
        this.cause = Cause;
    }
}
exports.DecryptionError = DecryptionError;
const ToKeyBuffer = (Key) => {
    if (Buffer.isBuffer(Key)) {
        if (Key.length !== KEY_LENGTH)
            throw new Error(`Encryption key must be ${KEY_LENGTH} bytes`);
        return Key;
    }
    if (!/^[0-9a-fA-F]{64}$/.test(Key))
        throw new Error("Encryption key must be 64 hex characters (32 bytes)");
    return Buffer.from(Key, "hex");
};
exports.ToKeyBuffer = ToKeyBuffer;
const Encrypt = (PlainText, Key) => {
    const KeyBuffer = (0, exports.ToKeyBuffer)(Key);
    const Iv = (0, node_crypto_1.randomBytes)(IV_LENGTH);
    const Cipher = (0, node_crypto_1.createCipheriv)(ALGORITHM, KeyBuffer, Iv);
    const CipherBuffer = Buffer.concat([Cipher.update(PlainText, "utf8"), Cipher.final()]);
    return Buffer.concat([Iv, Cipher.getAuthTag(), CipherBuffer]).toString("base64");
};
exports.Encrypt = Encrypt;
const Decrypt = (CipherText, Key) => {
    const KeyBuffer = (0, exports.ToKeyBuffer)(Key);
    const Payload = Buffer.from(CipherText, "base64");
    if (Payload.length < IV_LENGTH + AUTH_TAG_LENGTH)
        throw new DecryptionError();
    try {
        const Decipher = (0, node_crypto_1.createDecipheriv)(ALGORITHM, KeyBuffer, Payload.subarray(0, IV_LENGTH));
        Decipher.setAuthTag(Payload.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH));
        return Buffer.concat([Decipher.update(Payload.subarray(IV_LENGTH + AUTH_TAG_LENGTH)), Decipher.final()]).toString("utf8");
    }
    catch (ErrorInstance) {
        throw new DecryptionError(ErrorInstance);
    }
};
exports.Decrypt = Decrypt;
const CreateCipher = (HexKey) => {
    const KeyBuffer = (0, exports.ToKeyBuffer)(HexKey);
    return {
        Encrypt: (PlainText) => (0, exports.Encrypt)(PlainText, KeyBuffer),
        Decrypt: (CipherText) => (0, exports.Decrypt)(CipherText, KeyBuffer),
    };
};
exports.CreateCipher = CreateCipher;
const HmacSha256Hex = (Secret, Payload) => (0, node_crypto_1.createHmac)("sha256", Secret).update(Payload).digest("hex");
exports.HmacSha256Hex = HmacSha256Hex;
const Sha256Hex = (Payload) => (0, node_crypto_1.createHash)("sha256").update(Payload).digest("hex");
exports.Sha256Hex = Sha256Hex;
const SafeCompare = (Provided, Expected) => {
    const ProvidedBuffer = Buffer.from(Provided, "utf8");
    const ExpectedBuffer = Buffer.from(Expected, "utf8");
    if (ExpectedBuffer.length === 0 || ProvidedBuffer.length !== ExpectedBuffer.length)
        return false;
    return (0, node_crypto_1.timingSafeEqual)(ProvidedBuffer, ExpectedBuffer);
};
exports.SafeCompare = SafeCompare;
const HashApiKey = (ApiKey) => (0, exports.Sha256Hex)(ApiKey);
exports.HashApiKey = HashApiKey;
const GenerateApiKey = (Prefix) => {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(Prefix))
        throw new Error("API key prefix must be 1-32 chars of A-Z a-z 0-9 _ -");
    return `${Prefix}_${(0, node_crypto_1.randomBytes)(32).toString("base64url")}`;
};
exports.GenerateApiKey = GenerateApiKey;
const GenerateRandomString = (Length) => (0, node_crypto_1.randomBytes)(Math.ceil(Length / 2)).toString("hex").slice(0, Length);
exports.GenerateRandomString = GenerateRandomString;
