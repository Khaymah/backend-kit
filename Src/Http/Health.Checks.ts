export type THealthCheck = () => Promise<boolean | void> | boolean | void;

export type THealthCheckResult = {
  Name: string;
  Ok: boolean;
  LatencyMs: number;
  Error?: string;
};

const RunCheck = async (Name: string, Check: THealthCheck, TimeoutMs: number): Promise<THealthCheckResult> => {
  const StartedAt = Date.now();
  let Timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const Outcome = await Promise.race([
      Promise.resolve().then(() => Check()),
      new Promise<"TIMEOUT">((Resolve) => {
        Timer = setTimeout(() => Resolve("TIMEOUT"), TimeoutMs);
      }),
    ]);
    const LatencyMs = Date.now() - StartedAt;
    if (Outcome === "TIMEOUT") return { Name, Ok: false, LatencyMs, Error: `Timed out after ${TimeoutMs} ms` };
    return Outcome === false ? { Name, Ok: false, LatencyMs, Error: "Check failed" } : { Name, Ok: true, LatencyMs };
  } catch (ErrorInstance: unknown) {
    return {
      Name,
      Ok: false,
      LatencyMs: Date.now() - StartedAt,
      Error: ErrorInstance instanceof Error ? ErrorInstance.message : String(ErrorInstance),
    };
  } finally {
    if (Timer) clearTimeout(Timer);
  }
};

export const RunHealthChecks = (Checks: Record<string, THealthCheck>, TimeoutMs: number = 2_000): Promise<THealthCheckResult[]> =>
  Promise.all(Object.entries(Checks).map(([Name, Check]) => RunCheck(Name, Check, TimeoutMs)));
