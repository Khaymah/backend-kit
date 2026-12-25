export type TEncryptionKey = string | Buffer;
export interface ICipher {
    Encrypt(PlainText: string): string;
    Decrypt(CipherText: string): string;
}
export declare class DecryptionError extends Error {
    constructor(Cause?: unknown);
}
export declare const ToKeyBuffer: (Key: TEncryptionKey) => Buffer;
export declare const Encrypt: (PlainText: string, Key: TEncryptionKey) => string;
export declare const Decrypt: (CipherText: string, Key: TEncryptionKey) => string;
export declare const CreateCipher: (HexKey: string) => ICipher;
export declare const HmacSha256Hex: (Secret: string | Buffer, Payload: string | Uint8Array) => string;
export declare const Sha256Hex: (Payload: string | Uint8Array) => string;
export declare const SafeCompare: (Provided: string, Expected: string) => boolean;
export declare const HashApiKey: (ApiKey: string) => string;
export declare const GenerateApiKey: (Prefix: string) => string;
export declare const GenerateRandomString: (Length: number) => string;
