import { type DestinationStream } from "pino";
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
export declare const CreateLogger: (ServiceName: string, Module: string, Options?: TLoggerOptions) => ILogger;
export declare const NOOP_LOGGER: ILogger;
