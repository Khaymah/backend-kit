"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FormatValidationIssues = exports.IsFieldError = exports.MAX_VALIDATION_DETAILS = void 0;
exports.MAX_VALIDATION_DETAILS = 50;
const UNRECOGNIZED_KEYS = "unrecognized_keys";
const IsRecord = (Value) => typeof Value === "object" && Value !== null && !Array.isArray(Value);
const PathSegmentToString = (Segment) => {
    if (typeof Segment === "object" && Segment !== null && "key" in Segment) {
        return String(Segment.key);
    }
    return String(Segment);
};
const IssueParams = (Issue) => {
    const Params = {};
    if (typeof Issue.maximum === "number")
        Params.Max = Issue.maximum;
    if (typeof Issue.minimum === "number")
        Params.Min = Issue.minimum;
    if (typeof Issue.format === "string")
        Params.Format = Issue.format;
    return Object.keys(Params).length > 0 ? Params : undefined;
};
const IssueMessage = (Issue, Code) => {
    if (Code === UNRECOGNIZED_KEYS)
        return "Unrecognized key";
    return typeof Issue.message === "string" ? Issue.message : "Invalid value";
};
const FromIssue = (Raw) => {
    const Issue = IsRecord(Raw) ? Raw : {};
    const Code = typeof Issue.code === "string" ? Issue.code : "invalid";
    const Params = IssueParams(Issue);
    const Detail = {
        Field: Array.isArray(Issue.path) ? Issue.path.map(PathSegmentToString).join(".") : "",
        Code,
        Message: IssueMessage(Issue, Code),
    };
    return Params ? { ...Detail, Params } : Detail;
};
const FromFieldError = (Detail) => {
    const Clean = {
        Field: Detail.Field,
        Code: typeof Detail.Code === "string" ? Detail.Code : "invalid",
        Message: Detail.Message,
    };
    return IsRecord(Detail.Params) ? { ...Clean, Params: Detail.Params } : Clean;
};
const IsFieldError = (Detail) => IsRecord(Detail) && typeof Detail.Field === "string" && typeof Detail.Message === "string";
exports.IsFieldError = IsFieldError;
const FormatValidationIssues = (Issues) => Issues.slice(0, exports.MAX_VALIDATION_DETAILS).map((Raw) => ((0, exports.IsFieldError)(Raw) ? FromFieldError(Raw) : FromIssue(Raw)));
exports.FormatValidationIssues = FormatValidationIssues;
