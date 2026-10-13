// Experiment folders on disk. One self-describing experiment.json per
// experiment, plus the brief and skill files it points to. The server is the
// only writer, and every write is atomic (temp file + rename), so a crash
// leaves the old file or the new one, never half of each.

import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { DraftInput, Experiment, ExperimentSummary, ExperimentView, SkillRef } from "../shared/types.ts";
import { planCounts, trimFollowups } from "../shared/plan.ts";

export class StorageError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function writeFileAtomic(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${randomBytes(4).toString("hex")}`;
  writeFileSync(tmp, text);
  renameSync(tmp, path);
}

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function slug(title: string): string {
  return (
    title
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48)
      .replace(/-+$/, "") || "untitled"
  );
}

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Skill names become file names: keep them plain and unique. */
function skillFileNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n) => {
    const base = slug(n.replace(/\.md$/i, ""));
    let name = base;
    for (let i = 2; used.has(name); i++) name = `${base}-${i}`;
    used.add(name);
    return name;
  });
}

export function createStore(root: string) {
  const expDir = join(root, "experiments");

  function dirOf(id: string): string {
    if (!ID.test(id)) throw new StorageError(404, "No such experiment.");
    return join(expDir, id);
  }

  function read(id: string): Experiment {
    const file = join(dirOf(id), "experiment.json");
    if (!existsSync(file)) throw new StorageError(404, "No such experiment.");
    return JSON.parse(readFileSync(file, "utf8")) as Experiment;
  }

  function write(exp: Experiment): void {
    writeFileAtomic(join(dirOf(exp.id), "experiment.json"), JSON.stringify(exp, null, 2) + "\n");
  }

  /** Writes the brief and skill files and returns the setup that points to them. */
  function writeFiles(id: string, input: DraftInput): Experiment["setup"] {
    const dir = dirOf(id);
    const s = input.setup;

    let brief: Experiment["setup"]["brief"] = null;
    if (s.brief && s.brief.text.trim()) {
      writeFileAtomic(join(dir, "brief.md"), s.brief.text);
      brief = { file: "brief.md", sourceName: s.brief.sourceName, sha256: sha256(s.brief.text) };
    } else rmSync(join(dir, "brief.md"), { force: true });

    // A draft's skills are rewritten as a set, so removed ones leave no file behind.
    rmSync(join(dir, "skills"), { recursive: true, force: true });
    const names = skillFileNames(s.skills.map((k) => k.name));
    const skills: SkillRef[] = s.skills.map((k, i) => {
      const file = `skills/${names[i]}.md`;
      writeFileAtomic(join(dir, file), k.text);
      return { name: names[i], file, sha256: sha256(k.text) };
    });

    return {
      models: [...s.models],
      reasoning: s.reasoning,
      brief,
      skills,
      followups: trimFollowups(s.followups),
      audit: { engines: [...s.audit.engines], withAndWithoutTools: s.audit.withAndWithoutTools },
      repeats: s.repeats,
      parallel: s.parallel,
    };
  }

  return {
    list(): ExperimentSummary[] {
      if (!existsSync(expDir)) return [];
      return readdirSync(expDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && ID.test(d.name) && existsSync(join(expDir, d.name, "experiment.json")))
        .map((d) => {
          const e = read(d.name);
          return {
            id: e.id,
            title: e.title,
            status: e.status,
            createdAt: e.createdAt,
            updatedAt: e.updatedAt,
            runCount: e.runs.length,
            plan: planCounts({
              models: e.setup.models.length,
              skills: e.setup.skills.length,
              withAndWithoutTools: e.setup.audit.withAndWithoutTools,
              repeats: e.setup.repeats,
            }),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    get(id: string): ExperimentView {
      const e = read(id);
      const dir = dirOf(id);
      return {
        ...e,
        briefText: e.setup.brief ? readFileSync(join(dir, e.setup.brief.file), "utf8") : null,
        skillTexts: e.setup.skills.map((k) => readFileSync(join(dir, k.file), "utf8")),
      };
    },

    create(input: DraftInput): Experiment {
      let id: string;
      do id = `${slug(input.title)}-${randomBytes(3).toString("hex").slice(0, 4)}`;
      while (existsSync(join(expDir, id)));
      const now = new Date().toISOString();
      mkdirSync(join(expDir, id), { recursive: true });
      const exp: Experiment = {
        schema: 1,
        id,
        title: input.title.trim(),
        status: "draft",
        createdAt: now,
        updatedAt: now,
        queuedAt: null,
        setup: writeFiles(id, input),
        runs: [],
      };
      write(exp);
      return exp;
    },

    /** Save draft. Refused once queued: a run was promised against that exact setup. */
    update(id: string, input: DraftInput): Experiment {
      const old = read(id);
      if (old.status !== "draft") throw new StorageError(409, "This experiment is queued and can no longer be edited.");
      const exp: Experiment = { ...old, title: input.title.trim(), updatedAt: new Date().toISOString(), setup: writeFiles(id, input) };
      write(exp);
      return exp;
    },

    queue(id: string): Experiment {
      const old = read(id);
      if (old.status !== "draft") throw new StorageError(409, "This experiment is already queued.");
      const now = new Date().toISOString();
      const exp: Experiment = { ...old, status: "queued", queuedAt: now, updatedAt: now };
      write(exp);
      return exp;
    },

    remove(id: string): void {
      const e = read(id);
      if (e.status !== "draft") throw new StorageError(409, "Only drafts can be deleted.");
      rmSync(dirOf(id), { recursive: true, force: true });
    },
  };
}

export type Store = ReturnType<typeof createStore>;
