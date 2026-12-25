import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32;

export type TEncryptionKey = string | Buffer;

export interface ICipher {
  Encrypt(PlainText: string): string;
  Decrypt(CipherText: string): string;
}

export class DecryptionError extends Error {
  constructor(Cause?: unknown) {
    super("Unable to decrypt value (wrong key or tampered data)");
    this.name = "DecryptionError";
    this.cause = Cause;
  }
}

export const ToKeyBuffer = (Key: TEncryptionKey): Buffer => {
  if (Buffer.isBuffer(Key)) {
    if (Key.length !== KEY_LENGTH) throw new Error(`Encryption key must be ${KEY_LENGTH} bytes`);
    return Key;
  }
  if (!/^[0-9a-fA-F]{64}$/.test(Key)) throw new Error("Encryption key must be 64 hex characters (32 bytes)");
  return Buffer.from(Key, "hex");
};

export const Encrypt = (PlainText: string, Key: TEncryptionKey): string => {
  const KeyBuffer = ToKeyBuffer(Key);
  const Iv = randomBytes(IV_LENGTH);
  const Cipher = createCipheriv(ALGORITHM, KeyBuffer, Iv);
  const CipherBuffer = Buffer.concat([Cipher.update(PlainText, "utf8"), Cipher.final()]);
  return Buffer.concat([Iv, Cipher.getAuthTag(), CipherBuffer]).toString("base64");
};

export const Decrypt = (CipherText: string, Key: TEncryptionKey): string => {
  const KeyBuffer = ToKeyBuffer(Key);
  const Payload = Buffer.from(CipherText, "base64");
  if (Payload.length < IV_LENGTH + AUTH_TAG_LENGTH) throw new DecryptionError();
  try {
    const Decipher = createDecipheriv(ALGORITHM, KeyBuffer, Payload.subarray(0, IV_LENGTH));
    Decipher.setAuthTag(Payload.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH));
    return Buffer.concat([Decipher.update(Payload.subarray(IV_LENGTH + AUTH_TAG_LENGTH)), Decipher.final()]).toString("utf8");
  } catch (ErrorInstance: unknown) {
    throw new DecryptionError(ErrorInstance);
  }
};

export const CreateCipher = (HexKey: string): ICipher => {
  const KeyBuffer = ToKeyBuffer(HexKey);
  return {
    Encrypt: (PlainText: string) => Encrypt(PlainText, KeyBuffer),
    Decrypt: (CipherText: string) => Decrypt(CipherText, KeyBuffer),
  };
};

export const HmacSha256Hex = (Secret: string | Buffer, Payload: string | Uint8Array): string =>
  createHmac("sha256", Secret).update(Payload).digest("hex");

export const Sha256Hex = (Payload: string | Uint8Array): string => createHash("sha256").update(Payload).digest("hex");

export const SafeCompare = (Provided: string, Expected: string): boolean => {
  const ProvidedBuffer = Buffer.from(Provided, "utf8");
  const ExpectedBuffer = Buffer.from(Expected, "utf8");
  if (ExpectedBuffer.length === 0 || ProvidedBuffer.length !== ExpectedBuffer.length) return false;
  return timingSafeEqual(ProvidedBuffer, ExpectedBuffer);
};

export const HashApiKey = (ApiKey: string): string => Sha256Hex(ApiKey);

export const GenerateApiKey = (Prefix: string): string => {
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(Prefix)) throw new Error("API key prefix must be 1-32 chars of A-Z a-z 0-9 _ -");
  return `${Prefix}_${randomBytes(32).toString("base64url")}`;
};

export const GenerateRandomString = (Length: number): string =>
  randomBytes(Math.ceil(Length / 2)).toString("hex").slice(0, Length);
