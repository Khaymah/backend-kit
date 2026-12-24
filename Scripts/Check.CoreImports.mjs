import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const Root = join(dirname(fileURLToPath(import.meta.url)), "..");
const Source = join(Root, "Src");
const CORE_FOLDERS = ["Env", "Logger", "Lifecycle", "Crypto", "Errors", "Http"];
const ALLOWED_PACKAGES = new Set(["zod", "pino", "pino-pretty"]);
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

for (const Folder of CORE_FOLDERS) {
  for (const File of ListFiles(join(Source, Folder))) {
    const Text = readFileSync(File, "utf8");
    for (const Match of Text.matchAll(IMPORT_PATTERN)) {
      const Specifier = Match[1];
      if (Specifier.startsWith("node:")) continue;
      if (Specifier.startsWith(".")) {
        const TargetFolder = relative(Source, join(dirname(File), Specifier)).split(/[\\/]/)[0];
        if (!CORE_FOLDERS.includes(TargetFolder)) {
          Violations.push(`${relative(Root, File)} imports ${Specifier}, which is outside the core`);
        }
        continue;
      }
      if (!ALLOWED_PACKAGES.has(PackageName(Specifier))) {
        Violations.push(`${relative(Root, File)} imports ${Specifier}, which the core may not depend on`);
      }
    }
  }
}

if (Violations.length > 0) {
  console.error(Violations.join("\n"));
  process.exit(1);
}

console.log(`Core import check passed for ${CORE_FOLDERS.length} folders`);
