import Pino, { type DestinationStream, type Logger as PinoLogger } from "pino";
import PinoPretty from "pino-pretty";

export type TLogLevel = "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";

export type TLogContext = Record<string, unknown>;

export interface ILogger {
  Error(Message: string, Context?: TLogContext): void;
  Warn(Message: string, Context?: TLogContext): void;
  Info(Message: string, Context?: TLogContext): void;
  Debug(Message: string, Context?: TLogContext): void;
  Child(Module: string): ILogger;
}

export type TLoggerOptions = {
  Level?: TLogLevel;
  Pretty?: boolean;
  Destination?: DestinationStream;
};

const MAX_CAUSE_DEPTH = 3;
const QUERY_ERROR_MESSAGE = "Failed query";

type TQueryError = Error & { query: string; params: unknown[] };

const IsQueryError = (Value: Error): Value is TQueryError =>
  typeof (Value as { query?: unknown }).query === "string" && Array.isArray((Value as { params?: unknown }).params);

const DescribeError = (Value: Error, Depth: number = 0): TLogContext => {
  const Code = (Value as { code?: unknown }).code;
  const Described: TLogContext = { Name: Value.name, Message: Value.message, Stack: Value.stack };
  if (IsQueryError(Value)) {
    Described.Message = QUERY_ERROR_MESSAGE;
    Described.Query = Value.query;
    Described.Stack = Value.stack?.replace(Value.message, QUERY_ERROR_MESSAGE);
  }
  if (typeof Code === "string" || typeof Code === "number") Described.Code = Code;
  if (Value.cause instanceof Error && Depth < MAX_CAUSE_DEPTH) Described.Cause = DescribeError(Value.cause, Depth + 1);
  return Described;
};

const NormalizeContext = (Context: TLogContext | undefined): TLogContext => {
  if (!Context) return {};
  const Result: TLogContext = {};
  for (const [Key, Value] of Object.entries(Context)) {
    Result[Key] = Value instanceof Error ? DescribeError(Value) : Value;
  }
  return Result;
};

const WrapPino = (ServiceBase: PinoLogger, Module: string): ILogger => {
  const Base = ServiceBase.child({ Module });
  return {
    Error: (Message, Context) => Base.error(NormalizeContext(Context), Message),
    Warn: (Message, Context) => Base.warn(NormalizeContext(Context), Message),
    Info: (Message, Context) => Base.info(NormalizeContext(Context), Message),
    Debug: (Message, Context) => Base.debug(NormalizeContext(Context), Message),
    Child: (ChildModule: string) => WrapPino(ServiceBase, ChildModule),
  };
};

export const CreateLogger = (ServiceName: string, Module: string, Options: TLoggerOptions = {}): ILogger => {
  const Pretty = Options.Pretty ?? process.env.NODE_ENV === "development";
  const Destination: DestinationStream | undefined =
    Options.Destination ??
    (Pretty
      ? PinoPretty({
          colorize: true,
          translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
          ignore: "pid,hostname",
          messageKey: "Message",
          levelKey: "Level",
          timestampKey: "Timestamp",
          sync: true,
        })
      : undefined);

  const PinoOptions = {
    level: Options.Level ?? "info",
    base: undefined,
    messageKey: "Message",
    timestamp: (): string => `,"Timestamp":"${new Date().toISOString()}"`,
    formatters: { level: (Label: string) => ({ Level: Label }) },
  };
  const Base = Destination ? Pino(PinoOptions, Destination) : Pino(PinoOptions);
  return WrapPino(Base.child({ Service: ServiceName }), Module);
};

export const NOOP_LOGGER: ILogger = {
  Error: () => undefined,
  Warn: () => undefined,
  Info: () => undefined,
  Debug: () => undefined,
  Child: () => NOOP_LOGGER,
};
