import { SafeCompare } from "@khaymah/backend-kit/Crypto";
import { LoadEnv } from "@khaymah/backend-kit/Env";
import { AppError, ConflictError, ERROR_CODES } from "@khaymah/backend-kit/Errors";
import { BuildSuccessBody, CreateErrorMapper, PaginationQuerySchema, ToErrorBody } from "@khaymah/backend-kit/Http";
import type { TApiErrorResponse, TApiSuccessResponse } from "@khaymah/backend-kit/Http";
import { LifecycleManager } from "@khaymah/backend-kit/Lifecycle";
import { CreateLogger, NOOP_LOGGER } from "@khaymah/backend-kit/Logger";
import type { ILogger } from "@khaymah/backend-kit/Logger";
import { CreateRedisClient } from "@khaymah/backend-kit/Redis";
import { Sleep } from "@khaymah/backend-kit/Testing";

type TIsAny<TValue> = 0 extends 1 & TValue ? true : false;

const Logger: ILogger = NOOP_LOGGER;
const Mapped = CreateErrorMapper(Logger)(new ConflictError("Already exists"), { Method: "GET", Path: "/x", RequestId: "consumer-1234" });
const Page = PaginationQuerySchema.parse({}).Page;

export const ErrorBody: TApiErrorResponse = ToErrorBody(Mapped);
export const SuccessBody: TApiSuccessResponse<{ Page: number }> = BuildSuccessBody({ Page });
export const Status: number = Mapped.Status;
export const Code: string = ERROR_CODES.CONFLICT;
export const IsKnown: boolean = new ConflictError() instanceof AppError;

export const NothingIsAny: [
  TIsAny<typeof SafeCompare>,
  TIsAny<typeof LoadEnv>,
  TIsAny<typeof AppError>,
  TIsAny<typeof CreateErrorMapper>,
  TIsAny<typeof Mapped>,
  TIsAny<typeof Page>,
  TIsAny<typeof LifecycleManager>,
  TIsAny<typeof CreateLogger>,
  TIsAny<ILogger>,
  TIsAny<ReturnType<typeof CreateRedisClient>>,
  TIsAny<typeof Sleep>,
] = [false, false, false, false, false, false, false, false, false, false, false];
