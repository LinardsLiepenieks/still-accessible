// Archives finished experiments, one .tar.gz each, so a lost laptop doesn't
// lose the runs. .still-accessible/ is git-ignored and lives only here.
//
//   SA_BACKUP_DIR=<dir> npm run backup                 every finished experiment
//   SA_BACKUP_DIR=<dir> npm run backup -- <id> [<id> …] only these
//
// Writes <dir>/<id>.tar.gz. An archive is rewritten only when a file in the
// experiment changed after it was made (a retry, or a re-audit after an engine
// fix, which doesn't touch updatedAt), so re-running is cheap.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const data = process.env.SA_DATA_DIR ?? join(import.meta.dirname, "../.still-accessible");
const target = process.env.SA_BACKUP_DIR;
if (!target) {
  console.error("Set SA_BACKUP_DIR to the folder the archives go to.");
  process.exit(1);
}
const out = resolve(target);
mkdirSync(out, { recursive: true });

const expDir = join(data, "experiments");
const wanted = process.argv.slice(2);
const ids = wanted.length ? wanted : readdirSync(expDir).filter((d) => existsSync(join(expDir, d, "experiment.json")));

for (const id of ids) {
  const file = join(expDir, id, "experiment.json");
  if (!existsSync(file)) {
    console.error(`${id}: no such experiment`);
    process.exitCode = 1;
    continue;
  }
  const exp = JSON.parse(readFileSync(file, "utf8")) as { status: string; updatedAt: string };
  if (exp.status !== "done") {
    console.log(`${id}: ${exp.status}, skipped (archive it once it's done)`);
    continue;
  }
  const archive = join(out, `${id}.tar.gz`);
  const newest = readdirSync(join(expDir, id), { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .reduce((m, d) => Math.max(m, statSync(join(d.parentPath, d.name)).mtimeMs), 0);
  if (existsSync(archive) && statSync(archive).mtimeMs > newest) {
    console.log(`${id}: up to date`);
    continue;
  }
  const tmp = `${archive}.tmp`;
  execFileSync("tar", ["-czf", tmp, "-C", expDir, id]);
  renameSync(tmp, archive);
  console.log(`${id}: ${(statSync(archive).size / 1e6).toFixed(1)} MB → ${archive}`);
}
