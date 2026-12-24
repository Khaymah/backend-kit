import type { TFieldError } from "./Contract.ts";

export const MAX_VALIDATION_DETAILS = 50;

const UNRECOGNIZED_KEYS = "unrecognized_keys";

const IsRecord = (Value: unknown): Value is Record<string, unknown> =>
  typeof Value === "object" && Value !== null && !Array.isArray(Value);

const PathSegmentToString = (Segment: unknown): string => {
  if (typeof Segment === "object" && Segment !== null && "key" in Segment) {
    return String((Segment as { key: unknown }).key);
  }
  return String(Segment);
};

const IssueParams = (Issue: Record<string, unknown>): Record<string, unknown> | undefined => {
  const Params: Record<string, unknown> = {};
  if (typeof Issue.maximum === "number") Params.Max = Issue.maximum;
  if (typeof Issue.minimum === "number") Params.Min = Issue.minimum;
  if (typeof Issue.format === "string") Params.Format = Issue.format;
  return Object.keys(Params).length > 0 ? Params : undefined;
};

const IssueMessage = (Issue: Record<string, unknown>, Code: string): string => {
  if (Code === UNRECOGNIZED_KEYS) return "Unrecognized key";
  return typeof Issue.message === "string" ? Issue.message : "Invalid value";
};

const FromIssue = (Raw: unknown): TFieldError => {
  const Issue = IsRecord(Raw) ? Raw : {};
  const Code = typeof Issue.code === "string" ? Issue.code : "invalid";
  const Params = IssueParams(Issue);
  const Detail: TFieldError = {
    Field: Array.isArray(Issue.path) ? Issue.path.map(PathSegmentToString).join(".") : "",
    Code,
    Message: IssueMessage(Issue, Code),
  };
  return Params ? { ...Detail, Params } : Detail;
};

const FromFieldError = (Detail: TFieldError): TFieldError => {
  const Clean: TFieldError = {
    Field: Detail.Field,
    Code: typeof Detail.Code === "string" ? Detail.Code : "invalid",
    Message: Detail.Message,
  };
  return IsRecord(Detail.Params) ? { ...Clean, Params: Detail.Params } : Clean;
};

export const IsFieldError = (Detail: unknown): Detail is TFieldError =>
  IsRecord(Detail) && typeof Detail.Field === "string" && typeof Detail.Message === "string";

export const FormatValidationIssues = (Issues: readonly unknown[]): TFieldError[] =>
  Issues.slice(0, MAX_VALIDATION_DETAILS).map((Raw) => (IsFieldError(Raw) ? FromFieldError(Raw) : FromIssue(Raw)));
