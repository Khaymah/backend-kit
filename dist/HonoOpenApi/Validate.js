"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Validate = void 0;
const hono_openapi_1 = require("hono-openapi");
const App_Errors_ts_1 = require("../Errors/App.Errors.js");
const Validate = (Target, Schema) => (0, hono_openapi_1.validator)(Target, Schema, (Result) => {
    if (!Result.success)
        throw new App_Errors_ts_1.ValidationError(`Invalid request ${String(Target)}`, [...Result.error]);
});
exports.Validate = Validate;
