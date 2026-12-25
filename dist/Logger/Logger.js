"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NOOP_LOGGER = exports.CreateLogger = void 0;
const pino_1 = __importDefault(require("pino"));
const pino_pretty_1 = __importDefault(require("pino-pretty"));
const NormalizeContext = (Context) => {
    if (!Context)
        return {};
    const Result = {};
    for (const [Key, Value] of Object.entries(Context)) {
        Result[Key] =
            Value instanceof Error ? { Name: Value.name, Message: Value.message, Stack: Value.stack } : Value;
    }
    return Result;
};
const WrapPino = (ServiceBase, Module) => {
    const Base = ServiceBase.child({ Module });
    return {
        Error: (Message, Context) => Base.error(NormalizeContext(Context), Message),
        Warn: (Message, Context) => Base.warn(NormalizeContext(Context), Message),
        Info: (Message, Context) => Base.info(NormalizeContext(Context), Message),
        Debug: (Message, Context) => Base.debug(NormalizeContext(Context), Message),
        Child: (ChildModule) => WrapPino(ServiceBase, ChildModule),
    };
};
const CreateLogger = (ServiceName, Module, Options = {}) => {
    const Pretty = Options.Pretty ?? process.env.NODE_ENV === "development";
    const Destination = Options.Destination ??
        (Pretty
            ? (0, pino_pretty_1.default)({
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
        timestamp: () => `,"Timestamp":"${new Date().toISOString()}"`,
        formatters: { level: (Label) => ({ Level: Label }) },
    };
    const Base = Destination ? (0, pino_1.default)(PinoOptions, Destination) : (0, pino_1.default)(PinoOptions);
    return WrapPino(Base.child({ Service: ServiceName }), Module);
};
exports.CreateLogger = CreateLogger;
exports.NOOP_LOGGER = {
    Error: () => undefined,
    Warn: () => undefined,
    Info: () => undefined,
    Debug: () => undefined,
    Child: () => exports.NOOP_LOGGER,
};
