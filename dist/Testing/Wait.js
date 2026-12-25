"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WaitFor = exports.Sleep = void 0;
const Sleep = (Ms) => new Promise((Resolve) => setTimeout(Resolve, Ms));
exports.Sleep = Sleep;
const WaitFor = async (Predicate, TimeoutMs = 5_000, IntervalMs = 20) => {
    const Deadline = Date.now() + TimeoutMs;
    while (Date.now() < Deadline) {
        if (await Predicate())
            return;
        await (0, exports.Sleep)(IntervalMs);
    }
    throw new Error(`WaitFor timed out after ${TimeoutMs} ms`);
};
exports.WaitFor = WaitFor;
