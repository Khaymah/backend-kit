import { z } from "zod";
export declare const MAX_PAGE_LIMIT = 100;
export declare const PaginationQuerySchema: z.ZodObject<{
    Page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    Limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export declare const CursorQuerySchema: z.ZodObject<{
    Cursor: z.ZodOptional<z.ZodString>;
    Limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export declare const PaginationMetaSchema: z.ZodObject<{
    Page: z.ZodNumber;
    Limit: z.ZodNumber;
    Total: z.ZodNumber;
}, z.core.$strip>;
export declare const CursorMetaSchema: z.ZodObject<{
    Limit: z.ZodNumber;
    NextCursor: z.ZodNullable<z.ZodString>;
    HasMore: z.ZodBoolean;
}, z.core.$strip>;
export declare const FieldErrorSchema: z.ZodObject<{
    Field: z.ZodString;
    Code: z.ZodString;
    Message: z.ZodString;
    Params: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, z.core.$strip>;
export declare const ErrorResponseSchema: z.ZodObject<{
    Success: z.ZodLiteral<false>;
    Error: z.ZodObject<{
        Code: z.ZodString;
        Message: z.ZodString;
        Details: z.ZodArray<z.ZodUnknown>;
        RequestId: z.ZodString;
    }, z.core.$strip>;
}, z.core.$strip>;
export declare const UuidSchema: z.ZodUUID;
export declare const SuccessResponseSchema: <TData extends z.ZodType>(Data: TData) => z.ZodObject<{
    Success: z.ZodLiteral<true>;
    Data: TData;
    Message: z.ZodString;
}, z.core.$strip>;
export declare const PaginatedResponseSchema: <TItem extends z.ZodType>(Item: TItem) => z.ZodObject<{
    Success: z.ZodLiteral<true>;
    Data: z.ZodArray<TItem>;
    Message: z.ZodString;
    Meta: z.ZodObject<{
        Page: z.ZodNumber;
        Limit: z.ZodNumber;
        Total: z.ZodNumber;
    }, z.core.$strip>;
}, z.core.$strip>;
export declare const CursorPaginatedResponseSchema: <TItem extends z.ZodType>(Item: TItem) => z.ZodObject<{
    Success: z.ZodLiteral<true>;
    Data: z.ZodArray<TItem>;
    Message: z.ZodString;
    Meta: z.ZodObject<{
        Limit: z.ZodNumber;
        NextCursor: z.ZodNullable<z.ZodString>;
        HasMore: z.ZodBoolean;
    }, z.core.$strip>;
}, z.core.$strip>;
export declare const ToOffset: (Page: number, Limit: number) => number;
