import type { TFieldError } from "./Contract.mjs";
export declare const MAX_VALIDATION_DETAILS = 50;
export declare const IsFieldError: (Detail: unknown) => Detail is TFieldError;
export declare const FormatValidationIssues: (Issues: readonly unknown[]) => TFieldError[];
