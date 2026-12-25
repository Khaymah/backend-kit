import { describe, expect, it } from "bun:test";
import { BuildTestDatabaseUrl, CreateTestDatabase, NewId } from "../../Src/Postgres/Index.ts";

describe("Test database helpers", () => {
  it("builds the URL of a database on the test server", () => {
    expect(new URL(BuildTestDatabaseUrl("kit_test_example")).pathname).toBe("/kit_test_example");
  });

  it("refuses unsafe database and extension names before connecting", async () => {
    for (const Name of ["Bad-Name", 'x"; DROP DATABASE postgres; --', "ab", "1abc"]) {
      await expect(CreateTestDatabase(Name)).rejects.toThrow("Invalid test database name");
    }
    for (const Extension of ['vector"; DROP', "Vector", "pg trgm", "", "-leading"]) {
      await expect(CreateTestDatabase("kit_test_example", { Extensions: [Extension] })).rejects.toThrow("Invalid extension name");
    }
  });
});

describe("NewId", () => {
  it("returns time-ordered UUID v7 values", () => {
    const First = NewId();
    const Second = NewId();
    expect(First).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(Second > First).toBe(true);
  });
});
