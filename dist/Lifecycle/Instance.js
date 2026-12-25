"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CreateInstanceId = void 0;
const node_crypto_1 = require("node:crypto");
const node_os_1 = require("node:os");
const CreateInstanceId = (Configured) => {
    const Suffix = (0, node_crypto_1.randomBytes)(3).toString("hex");
    const Trimmed = Configured?.trim();
    if (Trimmed && Trimmed.length > 0)
        return `${Trimmed}:${Suffix}`;
    return `${(0, node_os_1.hostname)()}:${process.pid}:${Suffix}`;
};
exports.CreateInstanceId = CreateInstanceId;
