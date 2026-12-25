"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Validate = void 0;
const validator_1 = require("hono/validator");
const App_Errors_ts_1 = require("../Errors/App.Errors.js");
const Validate = (Target, Schema) => (0, validator_1.validator)(Target, async (Value) => {
    const Result = await Schema.safeParseAsync(Value);
    if (!Result.success)
        throw new App_Errors_ts_1.ValidationError(`Invalid request ${Target}`, Result.error.issues);
    return Result.data;
});
exports.Validate = Validate;
