"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BuildErrorBody = exports.BuildSuccessBody = void 0;
const BuildSuccessBody = (Data, Message = "OK", Meta) => Meta ? { Success: true, Data, Message, Meta } : { Success: true, Data, Message };
exports.BuildSuccessBody = BuildSuccessBody;
const BuildErrorBody = (Code, Message, Details, RequestId) => ({
    Success: false,
    Error: { Code, Message, Details, RequestId },
});
exports.BuildErrorBody = BuildErrorBody;
