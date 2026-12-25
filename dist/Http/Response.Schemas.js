"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ToOffset = exports.CursorPaginatedResponseSchema = exports.PaginatedResponseSchema = exports.SuccessResponseSchema = exports.UuidSchema = exports.ErrorResponseSchema = exports.FieldErrorSchema = exports.CursorMetaSchema = exports.PaginationMetaSchema = exports.CursorQuerySchema = exports.PaginationQuerySchema = exports.MAX_PAGE_LIMIT = void 0;
const zod_1 = require("zod");
exports.MAX_PAGE_LIMIT = 100;
const LimitSchema = zod_1.z.coerce.number().int().min(1).max(exports.MAX_PAGE_LIMIT).default(20);
exports.PaginationQuerySchema = zod_1.z.object({
    Page: zod_1.z.coerce.number().int().min(1).default(1),
    Limit: LimitSchema,
});
exports.CursorQuerySchema = zod_1.z.object({
    Cursor: zod_1.z.string().min(1).optional(),
    Limit: LimitSchema,
});
exports.PaginationMetaSchema = zod_1.z.object({
    Page: zod_1.z.number().int(),
    Limit: zod_1.z.number().int(),
    Total: zod_1.z.number().int(),
});
exports.CursorMetaSchema = zod_1.z.object({
    Limit: zod_1.z.number().int(),
    NextCursor: zod_1.z.string().nullable(),
    HasMore: zod_1.z.boolean(),
});
exports.FieldErrorSchema = zod_1.z.object({
    Field: zod_1.z.string(),
    Code: zod_1.z.string(),
    Message: zod_1.z.string(),
    Params: zod_1.z.record(zod_1.z.string(), zod_1.z.unknown()).optional(),
});
exports.ErrorResponseSchema = zod_1.z.object({
    Success: zod_1.z.literal(false),
    Error: zod_1.z.object({
        Code: zod_1.z.string(),
        Message: zod_1.z.string(),
        Details: zod_1.z.array(zod_1.z.unknown()),
        RequestId: zod_1.z.string(),
    }),
});
exports.UuidSchema = zod_1.z.uuid();
const SuccessResponseSchema = (Data) => zod_1.z.object({
    Success: zod_1.z.literal(true),
    Data,
    Message: zod_1.z.string(),
});
exports.SuccessResponseSchema = SuccessResponseSchema;
const PaginatedResponseSchema = (Item) => zod_1.z.object({
    Success: zod_1.z.literal(true),
    Data: zod_1.z.array(Item),
    Message: zod_1.z.string(),
    Meta: exports.PaginationMetaSchema,
});
exports.PaginatedResponseSchema = PaginatedResponseSchema;
const CursorPaginatedResponseSchema = (Item) => zod_1.z.object({
    Success: zod_1.z.literal(true),
    Data: zod_1.z.array(Item),
    Message: zod_1.z.string(),
    Meta: exports.CursorMetaSchema,
});
exports.CursorPaginatedResponseSchema = CursorPaginatedResponseSchema;
const ToOffset = (Page, Limit) => Math.max(0, (Page - 1) * Limit);
exports.ToOffset = ToOffset;
