import { randomBytes } from "node:crypto";
import { hostname } from "node:os";

export const CreateInstanceId = (Configured?: string | null): string => {
  const Suffix = randomBytes(3).toString("hex");
  const Trimmed = Configured?.trim();
  if (Trimmed && Trimmed.length > 0) return `${Trimmed}:${Suffix}`;
  return `${hostname()}:${process.pid}:${Suffix}`;
};
