import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const Root = join(dirname(fileURLToPath(import.meta.url)), "..");
const Source = join(Root, "Src");
const CORE_FOLDERS = ["Env", "Logger", "Lifecycle", "Crypto", "Errors", "Http", "Stores"];
const CORE_PACKAGES = ["zod", "pino", "pino-pretty"];
const ADAPTERS = {
  Hono: { Packages: ["hono"], Folders: [] },
  HonoOpenApi: { Packages: ["hono", "hono-openapi", "@scalar/hono-api-reference", "@standard-schema/spec"], Folders: [] },
  Postgres: { Packages: ["drizzle-orm", "pg", "uuidv7"], Folders: [] },
  Redis: { Packages: ["ioredis"], Folders: [] },
};
const RULES = {
  ...Object.fromEntries(CORE_FOLDERS.map((Folder) => [Folder, { Packages: CORE_PACKAGES, Folders: CORE_FOLDERS }])),
  ...Object.fromEntries(
    Object.entries(ADAPTERS).map(([Folder, Rule]) => [
      Folder,
      { Packages: [...CORE_PACKAGES, ...Rule.Packages], Folders: [...CORE_FOLDERS, Folder, ...Rule.Folders] },
    ]),
  ),
};
const IMPORT_PATTERN = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;

const ListFiles = (Folder) =>
  readdirSync(Folder).flatMap((Name) => {
    const Full = join(Folder, Name);
    if (statSync(Full).isDirectory()) return ListFiles(Full);
    return Full.endsWith(".ts") ? [Full] : [];
  });

const PackageName = (Specifier) =>
  Specifier.startsWith("@") ? Specifier.split("/").slice(0, 2).join("/") : Specifier.split("/")[0];

const Violations = [];

for (const [Folder, Rule] of Object.entries(RULES)) {
  for (const File of ListFiles(join(Source, Folder))) {
    const Text = readFileSync(File, "utf8");
    for (const Match of Text.matchAll(IMPORT_PATTERN)) {
      const Specifier = Match[1];
      if (Specifier.startsWith("node:")) continue;
      if (Specifier.startsWith(".")) {
        const TargetFolder = relative(Source, join(dirname(File), Specifier)).split(/[\\/]/)[0];
        if (!Rule.Folders.includes(TargetFolder)) {
          Violations.push(`${relative(Root, File)} imports ${Specifier}, which ${Folder} may not reach into`);
        }
        continue;
      }
      if (!Rule.Packages.includes(PackageName(Specifier))) {
        Violations.push(`${relative(Root, File)} imports ${Specifier}, which ${Folder} may not depend on`);
      }
    }
  }
}

if (Violations.length > 0) {
  console.error(Violations.join("\n"));
  process.exit(1);
}

console.log(`Import check passed: ${CORE_FOLDERS.length} core folders, ${Object.keys(ADAPTERS).length} adapters`);
