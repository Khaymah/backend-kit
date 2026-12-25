import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const Root = join(dirname(fileURLToPath(import.meta.url)), "..");
const Manifest = JSON.parse(readFileSync(join(Root, "package.json"), "utf8"));
const Tag = `v${Manifest.version}`;
const Temp = mkdtempSync(join(tmpdir(), "backend-kit-release-"));
const Environment = { ...process.env, GIT_INDEX_FILE: join(Temp, "index") };

const Fail = (Message) => {
  rmSync(Temp, { recursive: true, force: true });
  console.error(Message);
  process.exit(1);
};

const Git = (Args) => {
  const Result = spawnSync("git", Args, { cwd: Root, encoding: "utf8", env: Environment });
  if (Result.status !== 0) Fail(Result.stderr || `git ${Args.join(" ")} failed`);
  return Result.stdout.trim();
};

if (Git(["tag", "--list", Tag]) !== "") Fail(`Tag ${Tag} already exists`);
if (!existsSync(join(Root, "dist"))) Fail("dist is missing: run the build first");

const { scripts: _Scripts, devDependencies: _DevDependencies, ...Published } = Manifest;
const PublishedFile = join(Temp, "package.json");
writeFileSync(PublishedFile, `${JSON.stringify(Published, null, 2)}\n`);

Git(["add", "--force", "--", ...Manifest.files, "LICENSE"]);
const Blob = Git(["hash-object", "-w", PublishedFile]);
Git(["update-index", "--add", "--cacheinfo", `100644,${Blob},package.json`]);
const Tree = Git(["write-tree"]);
const Commit = Git(["commit-tree", Tree, "-p", "HEAD", "-m", `Release ${Tag}`]);
Git(["update-ref", `refs/tags/${Tag}`, Commit]);

rmSync(Temp, { recursive: true, force: true });
console.log(`${Tag} -> ${Commit}`);
