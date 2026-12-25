"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CloseRedis = exports.PingRedis = exports.CreateDedicatedConnection = exports.PrefixedKey = exports.CreateRedisClient = void 0;
const ioredis_1 = __importDefault(require("ioredis"));
const Logger_ts_1 = require("../Logger/Logger.js");
const DEDICATED_CONNECTION_READY_TIMEOUT_MS = 5_000;
const CreateRedisClient = (Options) => {
    const Logger = Options.Logger ?? Logger_ts_1.NOOP_LOGGER;
    const Client = new ioredis_1.default(Options.Url, {
        keyPrefix: Options.KeyPrefix,
        connectionName: Options.ConnectionName,
        lazyConnect: Options.LazyConnect ?? false,
        maxRetriesPerRequest: Options.MaxRetriesPerRequest === undefined ? 3 : Options.MaxRetriesPerRequest,
        retryStrategy: (Times) => Math.min(Times * 50, 2_000),
        ...Options.Extra,
    });
    Client.on("error", (ErrorInstance) => {
        Logger.Warn("Redis connection error", { Error: ErrorInstance instanceof Error ? ErrorInstance.message : String(ErrorInstance) });
    });
    return Client;
};
exports.CreateRedisClient = CreateRedisClient;
const PrefixedKey = (Client, Key) => `${Client.options.keyPrefix ?? ""}${Key}`;
exports.PrefixedKey = PrefixedKey;
const WaitForReady = (Connection) => new Promise((Resolve, Reject) => {
    const Timer = setTimeout(() => {
        Cleanup();
        Reject(new Error("Dedicated Redis connection was not ready in time"));
    }, DEDICATED_CONNECTION_READY_TIMEOUT_MS);
    const OnReady = () => {
        Cleanup();
        Resolve();
    };
    const OnError = (ErrorInstance) => {
        Cleanup();
        Reject(ErrorInstance instanceof Error ? ErrorInstance : new Error(String(ErrorInstance)));
    };
    const Cleanup = () => {
        clearTimeout(Timer);
        Connection.off("ready", OnReady);
        Connection.off("error", OnError);
    };
    Connection.once("ready", OnReady);
    Connection.once("error", OnError);
});
const CreateDedicatedConnection = async (Source, OnError) => {
    const Connection = Source.duplicate();
    Connection.on("error", OnError);
    if (Connection.status === "wait") {
        await Connection.connect();
        return Connection;
    }
    if (Connection.status !== "ready") {
        await WaitForReady(Connection);
    }
    return Connection;
};
exports.CreateDedicatedConnection = CreateDedicatedConnection;
const PingRedis = async (Client, TimeoutMs = 1_000) => {
    let Timer = null;
    try {
        const Timeout = new Promise((Resolve) => {
            Timer = setTimeout(() => Resolve("TIMEOUT"), TimeoutMs);
        });
        const Reply = await Promise.race([Client.ping(), Timeout]);
        return Reply === "PONG";
    }
    catch {
        return false;
    }
    finally {
        if (Timer)
            clearTimeout(Timer);
    }
};
exports.PingRedis = PingRedis;
const CloseRedis = async (Client) => {
    if (Client.status === "end")
        return;
    let Timer = null;
    const Ended = new Promise((Resolve) => {
        Client.once("end", () => Resolve());
        Timer = setTimeout(Resolve, 1_000);
    });
    try {
        await Client.quit();
    }
    catch {
        Client.disconnect(false);
    }
    await Ended;
    if (Timer)
        clearTimeout(Timer);
};
exports.CloseRedis = CloseRedis;
