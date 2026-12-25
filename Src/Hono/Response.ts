import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { BuildErrorBody, BuildSuccessBody } from "../Http/Contract.ts";
import type { TCursorMeta, TPaginationMeta, TResponseMeta } from "../Http/Contract.ts";
import { REQUEST_ID_HEADER } from "../Http/Request.Id.ts";
import { GetRequestId } from "./Request.Id.ts";

export const SendSuccess = <TData>(
  C: Context,
  Data: TData,
  Message: string = "OK",
  Status: ContentfulStatusCode = 200,
  Meta?: TResponseMeta,
): Response => C.json(BuildSuccessBody(Data, Message, Meta), Status);

export const SendCreated = <TData>(C: Context, Data: TData, Message: string = "Created"): Response =>
  SendSuccess(C, Data, Message, 201);

export const SendAccepted = <TData>(C: Context, Data: TData, Message: string = "Accepted"): Response =>
  SendSuccess(C, Data, Message, 202);

export const SendPaginated = <TItem>(C: Context, Items: TItem[], Meta: TPaginationMeta, Message: string = "OK"): Response =>
  SendSuccess(C, Items, Message, 200, Meta);

export const SendCursorPaginated = <TItem>(C: Context, Items: TItem[], Meta: TCursorMeta, Message: string = "OK"): Response =>
  SendSuccess(C, Items, Message, 200, Meta);

export const SendNoContent = (C: Context): Response => C.body(null, 204);

export const SendError = (
  C: Context,
  Status: ContentfulStatusCode,
  Code: string,
  Message: string,
  Details: unknown[] = [],
): Response => {
  const Id = GetRequestId(C);
  return C.json(BuildErrorBody(Code, Message, Details, Id), Status, { [REQUEST_ID_HEADER]: Id });
};
