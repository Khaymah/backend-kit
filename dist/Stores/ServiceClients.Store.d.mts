export declare const SERVICE_KEY_PREFIX = "psk";
export declare const KEY_PREFIX_DISPLAY_LENGTH = 12;
export type TServiceClient = {
    Id: string;
    Slug: string;
    Scopes: string[];
    IsActive: boolean;
};
export type TGeneratedServiceKey = {
    Key: string;
    KeyHash: string;
    KeyPrefix: string;
};
export type TRegisterServiceClientInput = {
    Name: string;
    Slug: string;
    Scopes: string[];
    Prefix?: string;
};
export type TRegisteredServiceClient = {
    Id: string;
    Key: string;
    KeyPrefix: string;
};
export interface IServiceClientStore {
    FindByKeyHash: (KeyHash: string) => Promise<TServiceClient | null>;
    Register: (Input: TRegisterServiceClientInput) => Promise<TRegisteredServiceClient>;
}
export declare const CreateServiceClientKey: (Prefix?: string) => TGeneratedServiceKey;
