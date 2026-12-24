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

const NormalizeContext = (Context: TLogContext | undefined): TLogContext => {
  if (!Context) return {};
  const Result: TLogContext = {};
  for (const [Key, Value] of Object.entries(Context)) {
    Result[Key] =
      Value instanceof Error ? { Name: Value.name, Message: Value.message, Stack: Value.stack } : Value;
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
