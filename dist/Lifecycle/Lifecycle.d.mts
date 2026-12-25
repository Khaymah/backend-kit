import type { ILogger } from "../Logger/Logger.mjs";
export declare const SHUTDOWN_ORDER: {
    readonly HTTP: 10;
    readonly WORKERS: 20;
    readonly LOCKS: 30;
    readonly CONNECTIONS: 90;
};
export type TShutdownHook = {
    Name: string;
    Fn: () => Promise<void> | void;
    Order: number;
};
export type TShutdownHookResult = {
    Name: string;
    Order: number;
    Status: "ok" | "failed" | "timeout";
    DurationMs: number;
    Error?: string;
};
export type TShutdownReport = {
    Reason: string;
    Clean: boolean;
    Results: TShutdownHookResult[];
};
export type TSignalHandlerOptions = {
    DrainTimeoutMs?: number;
    Logger?: ILogger;
    Signals?: NodeJS.Signals[];
    Exit?: (Code: number) => void;
};
export declare class LifecycleManager {
    private readonly Hooks;
    private Running;
    private DrainTimeoutMs;
    private Log;
    private InstalledSignals;
    OnShutdown(Name: string, Fn: () => Promise<void> | void, Order?: number): void;
    get IsShuttingDown(): boolean;
    RunShutdown(Reason: string, DrainTimeoutMs?: number): Promise<TShutdownReport>;
    private Execute;
    private RunHook;
    InstallSignalHandlers(Options?: TSignalHandlerOptions): void;
    UninstallSignalHandlers(): void;
}
export declare const DefaultLifecycle: LifecycleManager;
export declare const OnShutdown: (Name: string, Fn: () => Promise<void> | void, Order?: number) => void;
export declare const InstallSignalHandlers: (Options?: TSignalHandlerOptions) => void;
