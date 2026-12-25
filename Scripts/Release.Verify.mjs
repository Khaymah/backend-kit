import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PublishedManifestText } from "./Release.Manifest.mjs";

const Root = join(dirname(fileURLToPath(import.meta.url)), "..");
const Manifest = JSON.parse(readFileSync(join(Root, "package.json"), "utf8"));
const Tag = `refs/tags/v${Manifest.version}`;
const BUILD_FOLDER = "dist";
const REGULAR_FILE = "100644 blob";

const Fail = (Message) => {
  console.error(`Release check failed for ${Tag}: ${Message}`);
  process.exit(1);
};

const Git = (Args) => {
  const Result = spawnSync("git", Args, { cwd: Root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (Result.status !== 0) Fail(Result.stderr.trim() || `git ${Args.join(" ")} failed`);
  return Result.stdout;
};

const Entries = (Args) =>
  Git(["ls-tree", ...Args])
    .split("\n")
    .filter(Boolean)
    .map((Line) => {
      const [Kind, Path] = Line.split("\t");
      return { Kind: Kind.split(" ").slice(0, 2).join(" "), Path };
    });

const Head = Git(["rev-parse", "HEAD"]).trim();
if (Git(["cat-file", "-t", Tag]).trim() !== "commit") Fail("the tag does not point straight at a commit");
const Commit = Git(["rev-parse", Tag]).trim();
if (Git(["rev-list", "--parents", "-n", "1", Tag]).trim() !== `${Commit} ${Head}`) {
  Fail(`the tag is not one commit whose only parent is ${Head}`);
}

const CopiedFiles = [...Manifest.files.filter((Name) => Name !== BUILD_FOLDER), "LICENSE"];
const Expected = [`040000 tree\t${BUILD_FOLDER}`, ...[...CopiedFiles, "package.json"].map((Name) => `${REGULAR_FILE}\t${Name}`)].sort();
const Found = Entries([Tag])
  .map((Entry) => `${Entry.Kind}\t${Entry.Path}`)
  .sort();
if (Found.join("\n") !== Expected.join("\n")) Fail(`the tree holds ${JSON.stringify(Found)}, expected ${JSON.stringify(Expected)}`);

const Built = Entries(["-r", Tag, "--", BUILD_FOLDER]);
const Irregular = Built.filter((Entry) => Entry.Kind !== REGULAR_FILE);
if (Built.length === 0) Fail(`${BUILD_FOLDER} is empty`);
if (Irregular.length > 0) Fail(`${BUILD_FOLDER} holds something other than regular files: ${Irregular[0].Path}`);

for (const Name of CopiedFiles) {
  if (Git(["rev-parse", `${Tag}:${Name}`]) !== Git(["rev-parse", `HEAD:${Name}`])) Fail(`${Name} differs from the released commit`);
}
if (Git(["show", `${Tag}:package.json`]) !== PublishedManifestText(Manifest)) {
  Fail("package.json is not the released manifest without scripts and devDependencies");
}

console.log(`${Tag} -> ${Commit}: one commit on ${Head}, ${Built.length} files in ${BUILD_FOLDER}`);
