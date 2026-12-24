import { describe, expect, it } from "bun:test";
import { z } from "zod";
import {
  BuildErrorBody,
  BuildSuccessBody,
  CursorPaginatedResponseSchema,
  CursorQuerySchema,
  ErrorResponseSchema,
  FormatValidationIssues,
  IsFieldError,
  MAX_PAGE_LIMIT,
  MAX_VALIDATION_DETAILS,
  PaginatedResponseSchema,
  PaginationQuerySchema,
  REQUEST_ID_HEADER,
  ResolveRequestId,
  SuccessResponseSchema,
  ToOffset,
  UuidSchema,
} from "../../Src/Http/Index.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("Response bodies", () => {
  it("success, offset list and cursor list shapes", () => {
    expect(BuildSuccessBody({ A: 1 })).toEqual({ Success: true, Data: { A: 1 }, Message: "OK" });
    expect(BuildSuccessBody({ Id: "x" }, "Saved")).toEqual({ Success: true, Data: { Id: "x" }, Message: "Saved" });
    expect(BuildSuccessBody([1, 2], "OK", { Page: 2, Limit: 2, Total: 6 })).toEqual({
      Success: true,
      Data: [1, 2],
      Message: "OK",
      Meta: { Page: 2, Limit: 2, Total: 6 },
    });
    expect(BuildSuccessBody([1, 2], "OK", { Limit: 2, NextCursor: "abc", HasMore: true })).toEqual({
      Success: true,
      Data: [1, 2],
      Message: "OK",
      Meta: { Limit: 2, NextCursor: "abc", HasMore: true },
    });
  });

  it("error shape always has details and the request id", () => {
    expect(BuildErrorBody("ORDER_NOT_FOUND", "Order not found", [], "req-12345678")).toEqual({
      Success: false,
      Error: { Code: "ORDER_NOT_FOUND", Message: "Order not found", Details: [], RequestId: "req-12345678" },
    });
  });

  it("built bodies satisfy the published schemas", () => {
    expect(SuccessResponseSchema(z.object({ A: z.number() })).safeParse(BuildSuccessBody({ A: 1 })).success).toBe(true);
    expect(PaginatedResponseSchema(z.number()).safeParse(BuildSuccessBody([1, 2], "OK", { Page: 1, Limit: 20, Total: 2 })).success).toBe(true);
    expect(
      CursorPaginatedResponseSchema(z.number()).safeParse(BuildSuccessBody([1, 2], "OK", { Limit: 20, NextCursor: null, HasMore: false })).success,
    ).toBe(true);
    expect(ErrorResponseSchema.safeParse(BuildErrorBody("CONFLICT", "Conflict", [], "req-12345678")).success).toBe(true);
    expect(ErrorResponseSchema.safeParse({ Success: false, Error: { Code: "CONFLICT", Message: "Conflict", Details: [] } }).success).toBe(false);
  });
});

describe("Pagination queries", () => {
  it("offset: defaults, coercion and limits", () => {
    expect(PaginationQuerySchema.parse({})).toEqual({ Page: 1, Limit: 20 });
    expect(PaginationQuerySchema.parse({ Page: "3", Limit: "50" })).toEqual({ Page: 3, Limit: 50 });
    expect(PaginationQuerySchema.parse({ Limit: String(MAX_PAGE_LIMIT) }).Limit).toBe(100);
    for (const Query of [{ Limit: "101" }, { Limit: "0" }, { Page: "0" }, { Page: "1.5" }, { Page: "abc" }]) {
      expect(PaginationQuerySchema.safeParse(Query).success).toBe(false);
    }
    expect([ToOffset(1, 20), ToOffset(3, 20), ToOffset(0, 20)]).toEqual([0, 40, 0]);
  });

  it("cursor: optional cursor, same limit rules", () => {
    expect(CursorQuerySchema.parse({})).toEqual({ Limit: 20 });
    expect(CursorQuerySchema.parse({ Cursor: "abc", Limit: "5" })).toEqual({ Cursor: "abc", Limit: 5 });
    expect(CursorQuerySchema.safeParse({ Cursor: "" }).success).toBe(false);
    expect(CursorQuerySchema.safeParse({ Limit: "101" }).success).toBe(false);
  });

  it("UuidSchema accepts a uuid and rejects anything else", () => {
    expect(UuidSchema.safeParse("0193a5b0-7c3e-7d4a-9f1b-2c3d4e5f6a7b").success).toBe(true);
    expect(UuidSchema.safeParse("not-a-uuid").success).toBe(false);
  });
});

describe("FormatValidationIssues", () => {
  it("maps zod issues to field, code, message and limits, without the submitted value", () => {
    const Schema = z.object({
      Items: z.array(z.object({ Quantity: z.number().max(50) })),
      Email: z.email(),
      Name: z.string().min(2),
    });
    const Result = Schema.safeParse({ Items: [{ Quantity: 9041 }], Email: "typed-secret-value", Name: "x" });
    if (Result.success) throw new Error("Schema accepted invalid input");
    const Details = FormatValidationIssues(Result.error.issues);
    expect(Details.map((Detail) => [Detail.Field, Detail.Code, Detail.Params ?? null])).toEqual([
      ["Items.0.Quantity", "too_big", { Max: 50 }],
      ["Email", "invalid_format", { Format: "email" }],
      ["Name", "too_small", { Min: 2 }],
    ]);
    expect(Details.every((Detail) => Detail.Message.length > 0 && IsFieldError(Detail))).toBe(true);
    expect(JSON.stringify(Details)).not.toContain("typed-secret-value");
    expect(JSON.stringify(Details)).not.toContain("9041");
  });

  it("does not echo an unrecognized key the client sent", () => {
    const Result = z.strictObject({ Name: z.string() }).safeParse({ Name: "ok", "typed-secret-key": 1 });
    if (Result.success) throw new Error("Schema accepted invalid input");
    const Details = FormatValidationIssues(Result.error.issues);
    expect(Details).toEqual([{ Field: "", Code: "unrecognized_keys", Message: "Unrecognized key" }]);
    expect(JSON.stringify(Details)).not.toContain("typed-secret-key");
  });

  it("falls back to safe defaults for malformed issues and caps the list", () => {
    expect(FormatValidationIssues([null, "x", { path: "nope" }, { path: [{ key: "Name" }, 0] }])).toEqual([
      { Field: "", Code: "invalid", Message: "Invalid value" },
      { Field: "", Code: "invalid", Message: "Invalid value" },
      { Field: "", Code: "invalid", Message: "Invalid value" },
      { Field: "Name.0", Code: "invalid", Message: "Invalid value" },
    ]);
    const Many = Array.from({ length: MAX_VALIDATION_DETAILS + 25 }, (_, Index) => ({ path: [Index], code: "custom", message: "Bad" }));
    expect(FormatValidationIssues(Many).length).toBe(50);
  });
});

describe("ResolveRequestId", () => {
  it("keeps a safe incoming id and replaces anything else with a new uuid", () => {
    expect(REQUEST_ID_HEADER).toBe("X-Request-Id");
    expect(ResolveRequestId("0193a5b0-7c3e-7d4a-9f1b-2c3d4e5f6a7b")).toBe("0193a5b0-7c3e-7d4a-9f1b-2c3d4e5f6a7b");
    expect(ResolveRequestId("edge.req_42-abc")).toBe("edge.req_42-abc");
    for (const Incoming of [undefined, null, "", "short", "has space 12345", "line\nbreak-12345", "a".repeat(129), '{"x":"12345678"}']) {
      expect(ResolveRequestId(Incoming)).toMatch(UUID);
    }
    expect(ResolveRequestId()).not.toBe(ResolveRequestId());
  });
});
