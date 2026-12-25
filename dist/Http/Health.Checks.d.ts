export type THealthCheck = () => Promise<boolean | void> | boolean | void;
export type THealthCheckResult = {
    Name: string;
    Ok: boolean;
    LatencyMs: number;
    Error?: string;
};
export declare const RunHealthChecks: (Checks: Record<string, THealthCheck>, TimeoutMs?: number) => Promise<THealthCheckResult[]>;
