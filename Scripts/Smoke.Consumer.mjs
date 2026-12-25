import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const Root = join(dirname(fileURLToPath(import.meta.url)), "..");
const Manifest = JSON.parse(readFileSync(join(Root, "package.json"), "utf8"));
const Work = mkdtempSync(join(tmpdir(), "backend-kit-consumer-"));
const IS_WINDOWS = process.platform === "win32";
const Npm = IS_WINDOWS ? "npm.cmd" : "npm";
const Args = process.argv.slice(2);
const Option = (Name) => (Args.includes(Name) ? (Args[Args.indexOf(Name) + 1] ?? null) : null);
const Spec = Option("--spec");
const WITH_BUN = Option("--with") === "bun";
const BASE_FLAGS = ["--noEmit", "--strict", "--target", "es2022", "--skipLibCheck"];
const TYPE_CHECKS = [
  ["Types.Cjs.ts", "--module", "commonjs", "--moduleResolution", "node10", "--esModuleInterop"],
  ["Types.Cjs.ts", "--module", "node16"],
  ["Types.Cjs.ts", "--module", "nodenext"],
  ["Types.Esm.mts", "--module", "node16"],
  ["Types.Esm.mts", "--module", "nodenext"],
  ["Types.Esm.mts", "--module", "esnext", "--moduleResolution", "bundler"],
];

const Run = (Command, Args, Cwd = Work) => {
  const Result = spawnSync(Command, Args, { cwd: Cwd, stdio: "inherit", shell: IS_WINDOWS && Command === Npm });
  if (Result.status !== 0) {
    console.error(`Failed: ${Command} ${Args.join(" ")}`);
    process.exit(Result.status ?? 1);
  }
};

const Pinned = (Name) => `${Name}@${Manifest.devDependencies[Name]}`;

const PackTarball = () => {
  Run(Npm, ["pack", "--pack-destination", Work], Root);
  const Tarball = readdirSync(Work).find((Name) => Name.endsWith(".tgz"));
  if (!Tarball) {
    console.error("npm pack produced no tarball");
    process.exit(1);
  }
  return `./${Tarball}`;
};

const Target = Spec ?? PackTarball();
const Peers = [Pinned("zod"), Pinned("ioredis"), Pinned("typescript"), Pinned("@types/node")];

writeFileSync(join(Work, "package.json"), JSON.stringify({ name: "backend-kit-consumer", private: true }, null, 2));
if (WITH_BUN) Run("bun", ["add", Target, ...Peers]);
else Run(Npm, ["install", "--no-audit", "--no-fund", Target, ...Peers]);
console.log(`installed ${Target} with ${WITH_BUN ? "bun" : "npm"}`);

for (const Script of ["Smoke.Dist.cjs", "Smoke.Dist.mjs"]) {
  copyFileSync(join(Root, "Scripts", Script), join(Work, Script));
  Run(process.execPath, [Script]);
}

const Fixture = join(Root, "Scripts", "Fixtures", "Consumer.Types.ts");
copyFileSync(Fixture, join(Work, "Types.Cjs.ts"));
copyFileSync(Fixture, join(Work, "Types.Esm.mts"));
const Tsc = join(Work, "node_modules", "typescript", "bin", "tsc");
for (const [File, ...Flags] of TYPE_CHECKS) {
  Run(process.execPath, [Tsc, ...BASE_FLAGS, ...Flags, File]);
  console.log(`types: ${File} ok with ${Flags.join(" ")}`);
}

rmSync(Work, { recursive: true, force: true });
console.log("Consumer smoke test passed");
