export const Sleep = (Ms: number): Promise<void> => new Promise((Resolve) => setTimeout(Resolve, Ms));

export const WaitFor = async (
  Predicate: () => boolean | Promise<boolean>,
  TimeoutMs: number = 5_000,
  IntervalMs: number = 20,
): Promise<void> => {
  const Deadline = Date.now() + TimeoutMs;
  while (Date.now() < Deadline) {
    if (await Predicate()) return;
    await Sleep(IntervalMs);
  }
  throw new Error(`WaitFor timed out after ${TimeoutMs} ms`);
};
