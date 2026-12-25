"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotFoundHandler = exports.CreateErrorHandler = void 0;
const Error_Codes_ts_1 = require("../Errors/Error.Codes.js");
const Error_Mapper_ts_1 = require("../Http/Error.Mapper.js");
const Logger_ts_1 = require("../Logger/Logger.js");
const Request_Id_ts_1 = require("./Request.Id.js");
const Response_ts_1 = require("./Response.js");
// IMPORTANT: no instanceof HTTPException here. The app may load hono as an ES module while this file loads its CommonJS build, and the two builds have different classes.
const IsHttpError = (Value) => typeof Value.status === "number" && typeof Value.getResponse === "function";
const MapHttpError = (ErrorInstance, Request, Logger) => {
    const Carried = ErrorInstance.getResponse().headers;
    return (0, Error_Mapper_ts_1.MapClientStatusError)(ErrorInstance.status, ErrorInstance.message, Request, Logger, {
        RetryAfter: Carried.get("Retry-After"),
        WwwAuthenticate: Carried.get("WWW-Authenticate"),
    });
};
const RequestInfoOf = (C) => ({
    Method: C.req.method,
    Path: C.req.path,
    RequestId: (0, Request_Id_ts_1.GetRequestId)(C),
});
const CreateErrorHandler = (Logger = Logger_ts_1.NOOP_LOGGER) => {
    const MapError = (0, Error_Mapper_ts_1.CreateErrorMapper)(Logger);
    return (ErrorInstance, C) => {
        const Request = RequestInfoOf(C);
        const Mapped = IsHttpError(ErrorInstance) ? MapHttpError(ErrorInstance, Request, Logger) : MapError(ErrorInstance, Request);
        return C.json((0, Error_Mapper_ts_1.ToErrorBody)(Mapped), Mapped.Status, Mapped.Headers);
    };
};
exports.CreateErrorHandler = CreateErrorHandler;
const NotFoundHandler = (C) => (0, Response_ts_1.SendError)(C, 404, Error_Codes_ts_1.ERROR_CODES.NOT_FOUND, "Route not found");
exports.NotFoundHandler = NotFoundHandler;
