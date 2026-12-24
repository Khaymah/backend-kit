import { describe, expect, it } from "bun:test";
import { z } from "zod";
import {
  BASE_ENV_SHAPE,
  EnvValidationError,
  LoadEnv,
  ZEnvBoolean,
  ZEnvHexKey,
  ZEnvList,
  ZEnvNumber,
  ZEnvOptionalString,
  ZEnvString,
  ZEnvUrl,
} from "../../Src/Env/Index.ts";

const Schema = z.object({
  ...BASE_ENV_SHAPE,
  DATABASE_URL: ZEnvUrl(),
  FEATURE_ON: ZEnvBoolean(false),
  WORKERS: ZEnvNumber(4, { Min: 1, Max: 64 }),
  OPTIONAL_TOKEN: ZEnvOptionalString(),
  ORIGINS: ZEnvList(),
  APP_SECRET: ZEnvString(16),
  ENCRYPTION_KEY: ZEnvHexKey(),
});

const VALID = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  APP_SECRET: "0123456789abcdef",
  ENCRYPTION_KEY: "AB".repeat(32),
};

describe("Env helpers", () => {
  it("applies defaults and treats empty values as unset", () => {
    const Env = LoadEnv(Schema, { ...VALID, OPTIONAL_TOKEN: "  ", WORKERS: "", PORT: "" });
    expect(Env.NODE_ENV).toBe("development");
    expect(Env.PORT).toBe(3000);
    expect(Env.LOG_LEVEL).toBe("info");
    expect(Env.FEATURE_ON).toBe(false);
    expect(Env.WORKERS).toBe(4);
    expect(Env.OPTIONAL_TOKEN).toBeUndefined();
    expect(Env.ORIGINS).toEqual([]);
    expect(Env.ENCRYPTION_KEY).toBe("ab".repeat(32));
  });

  it("parses booleans, numbers and comma lists", () => {
    const Env = LoadEnv(Schema, { ...VALID, FEATURE_ON: "YES", WORKERS: "8", ORIGINS: "https://a.com, https://b.com,,", NODE_ENV: "production" });
    expect(Env.FEATURE_ON).toBe(true);
    expect(Env.WORKERS).toBe(8);
    expect(Env.ORIGINS).toEqual(["https://a.com", "https://b.com"]);
    expect(Env.NODE_ENV).toBe("production");
    expect(LoadEnv(Schema, { ...VALID, FEATURE_ON: "0" }).FEATURE_ON).toBe(false);
  });

  it("LoadEnv lists every problem at once without echoing values", () => {
    let Caught: unknown = null;
    try {
      LoadEnv(Schema, { DATABASE_URL: "not a url", FEATURE_ON: "maybe", WORKERS: "100", APP_SECRET: "short-secret-xyz".slice(0, 5), ENCRYPTION_KEY: "zz" });
    } catch (ErrorInstance: unknown) {
      Caught = ErrorInstance;
    }
    expect(Caught).toBeInstanceOf(EnvValidationError);
    const Problems = (Caught as EnvValidationError).Problems;
    const Names = Problems.map((Problem) => Problem.split(":")[0]).sort();
    expect(Names).toEqual(["APP_SECRET", "DATABASE_URL", "ENCRYPTION_KEY", "FEATURE_ON", "WORKERS"]);
    expect((Caught as Error).message).toContain("Invalid environment configuration");
    expect((Caught as Error).message).not.toContain("short");
  });
});
