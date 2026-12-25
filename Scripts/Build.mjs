import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const Root = join(dirname(fileURLToPath(import.meta.url)), "..");
const Dist = join(Root, "dist");
const Require = createRequire(import.meta.url);
const ESM_ENTRY = 'export * from "./Index.js";\n';
const TS_SPECIFIER = /(\bfrom\s*|\bimport\s*\(\s*)(["'])(\.{1,2}\/[^"']+)\.ts\2/g;
const JS_SPECIFIER = /(\bfrom\s*|\bimport\s*\(\s*)(["'])(\.{1,2}\/[^"']+)\.js\2/g;

const ListDeclarations = (Folder) =>
  readdirSync(Folder).flatMap((Name) => {
    const Full = join(Folder, Name);
    if (statSync(Full).isDirectory()) return ListDeclarations(Full);
    return Full.endsWith(".d.ts") ? [Full] : [];
  });

rmSync(Dist, { recursive: true, force: true });

const Compile = spawnSync(process.execPath, [Require.resolve("typescript/bin/tsc"), "-p", join(Root, "tsconfig.build.json")], {
  stdio: "inherit",
});
if (Compile.status !== 0) process.exit(Compile.status ?? 1);

for (const File of ListDeclarations(Dist)) {
  const Text = readFileSync(File, "utf8");
  const Rewritten = Text.replace(TS_SPECIFIER, "$1$2$3.js$2");
  if (Rewritten !== Text) writeFileSync(File, Rewritten);
  writeFileSync(File.replace(/\.d\.ts$/, ".d.mts"), Rewritten.replace(JS_SPECIFIER, "$1$2$3.mjs$2"));
}

const Manifest = JSON.parse(readFileSync(join(Root, "package.json"), "utf8"));

for (const Subpath of Object.keys(Manifest.exports)) {
  const Folder = join(Dist, Subpath.replace(/^\.\//, ""));
  if (!existsSync(join(Folder, "Index.js"))) {
    console.error(`Missing build output for ${Subpath}`);
    process.exit(1);
  }
  writeFileSync(join(Folder, "Index.mjs"), ESM_ENTRY);
}

console.log(`Built ${Object.keys(Manifest.exports).length} entry points`);
