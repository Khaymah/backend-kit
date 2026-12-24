export type TPaginationMeta = {
  Page: number;
  Limit: number;
  Total: number;
};

export type TCursorMeta = {
  Limit: number;
  NextCursor: string | null;
  HasMore: boolean;
};

export type TResponseMeta = TPaginationMeta | TCursorMeta;

export type TFieldError = {
  Field: string;
  Code: string;
  Message: string;
  Params?: Record<string, unknown>;
};

export type TApiSuccessResponse<TData> = {
  Success: true;
  Data: TData;
  Message: string;
  Meta?: TResponseMeta;
};

export type TApiErrorResponse = {
  Success: false;
  Error: {
    Code: string;
    Message: string;
    Details: unknown[];
    RequestId: string;
  };
};

export type TApiResponse<TData> = TApiSuccessResponse<TData> | TApiErrorResponse;

export const BuildSuccessBody = <TData>(Data: TData, Message: string = "OK", Meta?: TResponseMeta): TApiSuccessResponse<TData> =>
  Meta ? { Success: true, Data, Message, Meta } : { Success: true, Data, Message };

export const BuildErrorBody = (Code: string, Message: string, Details: unknown[], RequestId: string): TApiErrorResponse => ({
  Success: false,
  Error: { Code, Message, Details, RequestId },
});
