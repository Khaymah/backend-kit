import { z } from "zod";

export const MAX_PAGE_LIMIT = 100;

const LimitSchema = z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(20);

export const PaginationQuerySchema = z.object({
  Page: z.coerce.number().int().min(1).default(1),
  Limit: LimitSchema,
});

export const CursorQuerySchema = z.object({
  Cursor: z.string().min(1).optional(),
  Limit: LimitSchema,
});

export const PaginationMetaSchema = z.object({
  Page: z.number().int(),
  Limit: z.number().int(),
  Total: z.number().int(),
});

export const CursorMetaSchema = z.object({
  Limit: z.number().int(),
  NextCursor: z.string().nullable(),
  HasMore: z.boolean(),
});

export const FieldErrorSchema = z.object({
  Field: z.string(),
  Code: z.string(),
  Message: z.string(),
  Params: z.record(z.string(), z.unknown()).optional(),
});

export const ErrorResponseSchema = z.object({
  Success: z.literal(false),
  Error: z.object({
    Code: z.string(),
    Message: z.string(),
    Details: z.array(z.unknown()),
    RequestId: z.string(),
  }),
});

export const UuidSchema = z.uuid();

export const SuccessResponseSchema = <TData extends z.ZodType>(Data: TData) =>
  z.object({
    Success: z.literal(true),
    Data,
    Message: z.string(),
  });

export const PaginatedResponseSchema = <TItem extends z.ZodType>(Item: TItem) =>
  z.object({
    Success: z.literal(true),
    Data: z.array(Item),
    Message: z.string(),
    Meta: PaginationMetaSchema,
  });

export const CursorPaginatedResponseSchema = <TItem extends z.ZodType>(Item: TItem) =>
  z.object({
    Success: z.literal(true),
    Data: z.array(Item),
    Message: z.string(),
    Meta: CursorMetaSchema,
  });

export const ToOffset = (Page: number, Limit: number): number => Math.max(0, (Page - 1) * Limit);
