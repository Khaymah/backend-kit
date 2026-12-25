export declare const Sleep: (Ms: number) => Promise<void>;
export declare const WaitFor: (Predicate: () => boolean | Promise<boolean>, TimeoutMs?: number, IntervalMs?: number) => Promise<void>;
