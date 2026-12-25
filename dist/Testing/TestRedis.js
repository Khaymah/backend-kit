"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateTestRedis = exports.BuildTestRedisUrl = exports.DEFAULT_TEST_REDIS_URL = void 0;
const Redis_Factory_ts_1 = require("../Redis/Redis.Factory.js");
exports.DEFAULT_TEST_REDIS_URL = "redis://127.0.0.1:6379";
const BuildTestRedisUrl = (DbIndex) => {
    const Parsed = new URL(process.env.TEST_REDIS_URL ?? exports.DEFAULT_TEST_REDIS_URL);
    Parsed.pathname = `/${DbIndex}`;
    return Parsed.toString();
};
exports.BuildTestRedisUrl = BuildTestRedisUrl;
const CreateTestRedis = async (DbIndex, Options = {}) => {
    if (!Number.isInteger(DbIndex) || DbIndex < 0 || DbIndex > 15) {
        throw new Error(`Invalid Redis DB index ${DbIndex} (0-15)`);
    }
    const Url = (0, exports.BuildTestRedisUrl)(DbIndex);
    const Client = (0, Redis_Factory_ts_1.CreateRedisClient)({ Url, KeyPrefix: Options.KeyPrefix, LazyConnect: true, MaxRetriesPerRequest: 1 });
    await Client.connect();
    await Client.flushdb();
    return {
        Client,
        Url,
        DbIndex,
        Flush: async () => {
            await Client.flushdb();
        },
        Close: () => (0, Redis_Factory_ts_1.CloseRedis)(Client),
    };
};
exports.CreateTestRedis = CreateTestRedis;
