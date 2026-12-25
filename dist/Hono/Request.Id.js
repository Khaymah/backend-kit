"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RequestId = exports.GetRequestId = exports.REQUEST_ID_VARIABLE = void 0;
const Request_Id_ts_1 = require("../Http/Request.Id.js");
exports.REQUEST_ID_VARIABLE = "RequestId";
const GetRequestId = (C) => {
    const Existing = C.get(exports.REQUEST_ID_VARIABLE);
    if (typeof Existing === "string")
        return Existing;
    const Resolved = (0, Request_Id_ts_1.ResolveRequestId)(C.req.header(Request_Id_ts_1.REQUEST_ID_HEADER));
    C.set(exports.REQUEST_ID_VARIABLE, Resolved);
    return Resolved;
};
exports.GetRequestId = GetRequestId;
const RequestId = () => async (C, Next) => {
    const Id = (0, exports.GetRequestId)(C);
    try {
        await Next();
    }
    catch (Thrown) {
        throw Thrown instanceof Error ? Thrown : new Error("A value that is not an Error was thrown", { cause: Thrown });
    }
    C.header(Request_Id_ts_1.REQUEST_ID_HEADER, Id);
};
exports.RequestId = RequestId;
