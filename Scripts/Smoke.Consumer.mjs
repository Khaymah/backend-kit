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
const BASE_FLAGS = ["--noEmit", "--strict", "--target", "es2022", "--pretty", "false"];
const PACKAGE_PATH = `node_modules/${Manifest.name}/`;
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

const PeerOverrides = (Option("--peers") ?? "").split(",").filter(Boolean);
const HAS_PEERS_FLAG = Args.some((Arg) => Arg.startsWith("--peers"));
if ((HAS_PEERS_FLAG && PeerOverrides.length === 0) || PeerOverrides.some((Entry) => Entry.lastIndexOf("@") < 1)) {
  console.error('Usage: --peers "<name>@<range>,<name>@<range>"');
  process.exit(1);
}
const Overrides = new Map(PeerOverrides.map((Entry) => [Entry.slice(0, Entry.lastIndexOf("@")), Entry]));
const Pinned = (Name) => Overrides.get(Name) ?? `${Name}@${Manifest.devDependencies[Name]}`;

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
const PEER_NAMES = Object.keys(Manifest.peerDependencies);
const UnknownOverrides = [...Overrides.keys()].filter((Name) => !PEER_NAMES.includes(Name));
if (UnknownOverrides.length > 0) {
  console.error(`--peers names a package that is not a peer dependency: ${UnknownOverrides.join(", ")}`);
  process.exit(1);
}
const Peers = [...PEER_NAMES, "typescript", "@types/node", "@types/pg"].map(Pinned);

writeFileSync(join(Work, "package.json"), JSON.stringify({ name: "backend-kit-consumer", private: true }, null, 2));
if (WITH_BUN) Run("bun", ["add", Target, ...Peers]);
else Run(Npm, ["install", "--no-audit", "--no-fund", "--ignore-scripts", Target, ...Peers]);
console.log(`installed ${Target} with ${WITH_BUN ? "bun" : "npm"}`);

for (const Script of ["Smoke.Dist.cjs", "Smoke.Dist.mjs"]) {
  copyFileSync(join(Root, "Scripts", Script), join(Work, Script));
  Run(process.execPath, [Script]);
}

const Fixture = join(Root, "Scripts", "Fixtures", "Consumer.Types.ts");
copyFileSync(Fixture, join(Work, "Types.Cjs.ts"));
copyFileSync(Fixture, join(Work, "Types.Esm.mts"));
const Tsc = join(Work, "node_modules", "typescript", "bin", "tsc");
const InstalledHono = JSON.parse(readFileSync(join(Work, "node_modules", "hono", "package.json"), "utf8"));
const HONO_IS_ESM_ONLY = Number.parseInt(InstalledHono.version, 10) >= 5 && InstalledHono.exports?.["."]?.require === undefined;
const CannotImportEsmOnly = (File, Flags) => File === "Types.Cjs.ts" && (Flags.includes("node10") || Flags.includes("node16"));
for (const [File, ...Flags] of TYPE_CHECKS) {
  if (HONO_IS_ESM_ONLY && CannotImportEsmOnly(File, Flags)) {
    console.log(`types: skipped ${File} with ${Flags.join(" ")}, a CommonJS file cannot import hono ${InstalledHono.version} there`);
    continue;
  }
  const Result = spawnSync(process.execPath, [Tsc, ...BASE_FLAGS, ...Flags, File], { cwd: Work, encoding: "utf8" });
  if (Result.status === null) {
    console.error(`Failed to run the compiler for ${File}`);
    process.exit(1);
  }
  const Ours = `${Result.stdout}${Result.stderr}`
    .split("\n")
    .filter((Line) => Line.includes("error TS") && (Line.startsWith(File) || Line.includes(PACKAGE_PATH)));
  if (Ours.length > 0) {
    console.error(Ours.join("\n"));
    console.error(`Failed: types for ${File} with ${Flags.join(" ")}`);
    process.exit(1);
  }
  console.log(`types: ${File} and the package declarations ok with ${Flags.join(" ")}`);
}

rmSync(Work, { recursive: true, force: true });
console.log("Consumer smoke test passed");
