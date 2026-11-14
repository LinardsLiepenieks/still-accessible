// Experiment folders on disk. One self-describing experiment.json per
// experiment, plus the brief and skill files it points to, and one folder per
// run (run.json, transcript.json, turn-N.html, and <fingerprint>/turn-N.json
// under audit/, dom/ and identity/).
// This is the only module that
// knows the layout; the server is the only writer, and every write is atomic
// (temp file + rename), so a crash leaves the old file or the new one, never
// half of each.

import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { AuditCell, DomSnapshot, DraftInput, EngineAudit, Experiment, ExperimentSummary, ExperimentView, RunRecord, RunSummary, SkillRef, TurnIdentity } from "../shared/types.ts";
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

function readJson<T>(file: string): T | null {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null;
}

function writeJson(file: string, value: unknown): void {
  writeFileAtomic(file, JSON.stringify(value, null, 2) + "\n");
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
    const exp = JSON.parse(readFileSync(file, "utf8")) as Experiment;
    return exp;
  }

  function write(exp: Experiment): void {
    writeJson(join(dirOf(exp.id), "experiment.json"), exp);
  }

  function runDirOf(id: string, runId: string): string {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(runId)) throw new StorageError(400, "Bad run id.");
    return join(dirOf(id), "runs", runId);
  }

  function auditFileOf(id: string, runId: string, fingerprint: string, turn: number): string {
    if (!/^[a-z]+@[A-Za-z0-9.+_-]+$/.test(fingerprint)) throw new StorageError(400, "Bad audit fingerprint.");
    return join(runDirOf(id, runId), "audit", fingerprint, `turn-${turn}.json`);
  }

  /** dom/ (page snapshots) and identity/ (turn-to-turn comparisons) are kept per fingerprint, like audits. */
  function derivedFileOf(kind: "dom" | "identity", id: string, runId: string, fingerprint: string, turn: number): string {
    if (!/^[a-z]+@[A-Za-z0-9.+_-]+$/.test(fingerprint)) throw new StorageError(400, "Bad fingerprint.");
    return join(runDirOf(id, runId), kind, fingerprint, `turn-${turn}.json`);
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
      brief,
      skills,
      followups: trimFollowups(s.followups),
      audit: { engines: [...s.audit.engines] },
      feedback: s.feedback,
      repeats: s.repeats,
      parallel: s.parallel,
      baseline: s.baseline !== false,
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
            runCount: e.runs.filter((r) => r.status === "done" || r.status === "failed").length,
            failedCount: e.runs.filter((r) => r.status === "failed").length,
            plan: planCounts({
              models: e.setup.models.length,
              skills: e.setup.skills.length,
              feedback: e.setup.feedback,
              repeats: e.setup.repeats,
              baseline: e.setup.baseline,
            }),
            runs: e.runs,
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

    /** Where a run's files live. */
    runDir: runDirOf,

    /** A run's full record, as the runner last confirmed it. */
    readRun(id: string, runId: string): RunRecord {
      read(id);
      const record = readJson<RunRecord>(join(runDirOf(id, runId), "run.json"));
      if (!record) throw new StorageError(404, "No such run.");
      return record;
    },

    /**
     * A run as last confirmed, to start or resume it: its record (null before
     * its first save) and its transcript cut back to the last turn run.json
     * records, dropping anything written by a turn that never got confirmed.
     */
    loadRun(id: string, runId: string): { record: RunRecord | null; history: unknown[] } {
      const dir = runDirOf(id, runId);
      const record = readJson<RunRecord>(join(dir, "run.json"));
      const history = readJson<unknown[]>(join(dir, "transcript.json")) ?? [];
      return { record, history: history.slice(0, record?.turns.at(-1)?.historyLength ?? 0) };
    },

    /** Saves run.json. */
    saveRun(id: string, runId: string, record: RunRecord): void {
      writeJson(join(runDirOf(id, runId), "run.json"), record);
    },

    /** Saves one turn: its page if it had one, then the transcript, then run.json, which is what confirms the turn. */
    /** `pages`: the turn's page, plus its draft when the model reviewed it. */
    saveTurn(id: string, runId: string, pages: { file: string; html: string }[], history: unknown[], record: RunRecord): void {
      const dir = runDirOf(id, runId);
      for (const page of pages) writeFileAtomic(join(dir, page.file), page.html);
      writeJson(join(dir, "transcript.json"), history);
      writeJson(join(dir, "run.json"), record);
    },

    /** A turn's page or its pre-review draft, or null. Only turn-N(-draft).html files inside the run folder. */
    readPage(id: string, runId: string, file: string): string | null {
      if (!/^turn-\d{1,4}(-draft)?\.html$/.test(file)) return null;
      read(id);
      const path = join(runDirOf(id, runId), file);
      return existsSync(path) ? readFileSync(path, "utf8") : null;
    },

    /** The experiment the runner should work on: one already running (resume), else the earliest queued. */
    nextToRun(): string | null {
      if (!existsSync(expDir)) return null;
      const all = readdirSync(expDir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && ID.test(d.name) && existsSync(join(expDir, d.name, "experiment.json")))
        .map((d) => read(d.name));
      const running = all.find((e) => e.status === "running");
      if (running) return running.id;
      const queued = all.filter((e) => e.status === "queued").sort((a, b) => (a.queuedAt ?? "").localeCompare(b.queuedAt ?? ""));
      return queued[0]?.id ?? null;
    },

    /** queued → running, with the expanded run list. */
    start(id: string, runs: RunSummary[]): Experiment {
      const old = read(id);
      if (old.status !== "queued") throw new StorageError(409, "Only a queued experiment can start.");
      const now = new Date().toISOString();
      const exp: Experiment = { ...old, status: "running", startedAt: now, updatedAt: now, runs };
      write(exp);
      return exp;
    },

    /** Updates one run's summary. Fields it leaves out are kept, so the runner's progress and the audit's cells don't overwrite each other. */
    setRun(id: string, run: RunSummary): void {
      const old = read(id);
      const exp: Experiment = { ...old, updatedAt: new Date().toISOString(), runs: old.runs.map((r) => (r.id === run.id ? { ...r, ...run } : r)) };
      write(exp);
    },

    /** Sets one turn's audit cell in its run's summary. */
    setAuditCell(id: string, runId: string, turn: number, cell: AuditCell): void {
      const old = read(id);
      const runs = old.runs.map((r) => {
        if (r.id !== runId) return r;
        const audit = [...(r.audit ?? [])];
        while (audit.length < turn) audit.push(null);
        audit[turn - 1] = cell;
        return { ...r, audit };
      });
      write({ ...old, runs });
    },

    hasAudit(id: string, runId: string, fingerprint: string, turn: number): boolean {
      return existsSync(auditFileOf(id, runId, fingerprint, turn));
    },

    readAudit(id: string, runId: string, fingerprint: string, turn: number): EngineAudit | null {
      return readJson<EngineAudit>(auditFileOf(id, runId, fingerprint, turn));
    },

    /** Saves one engine's audit of one page. A new fingerprint is a new folder; nothing is overwritten by a re-audit. */
    saveAudit(id: string, runId: string, audit: EngineAudit): void {
      writeJson(auditFileOf(id, runId, audit.fingerprint, audit.turn), audit);
    },

    readSnapshot(id: string, runId: string, fingerprint: string, turn: number): DomSnapshot | null {
      return readJson<DomSnapshot>(derivedFileOf("dom", id, runId, fingerprint, turn));
    },

    saveSnapshot(id: string, runId: string, snapshot: DomSnapshot): void {
      writeJson(derivedFileOf("dom", id, runId, snapshot.fingerprint, snapshot.turn), snapshot);
    },

    readIdentity(id: string, runId: string, fingerprint: string, turn: number): TurnIdentity | null {
      return readJson<TurnIdentity>(derivedFileOf("identity", id, runId, fingerprint, turn));
    },

    saveIdentity(id: string, runId: string, identity: TurnIdentity): void {
      writeJson(derivedFileOf("identity", id, runId, identity.fingerprint, identity.turn), identity);
    },

    /**
     * done → running again, with every failed run pending: each continues from
     * its last saved turn. The failure is kept in run.json's resumedAfter.
     * Returns how many runs were reset.
     */
    retryFailed(id: string): { experiment: Experiment; retried: number } {
      const old = read(id);
      if (old.status !== "done") throw new StorageError(409, "Only a finished experiment's failed runs can be retried.");
      const failed = old.runs.filter((r) => r.status === "failed");
      if (failed.length === 0) throw new StorageError(409, "No failed runs to retry.");
      const now = new Date().toISOString();
      for (const r of failed) {
        const file = join(runDirOf(id, r.id), "run.json");
        const record = readJson<RunRecord>(file);
        if (!record) continue;
        const resumedAfter = [...(record.resumedAfter ?? []), ...(record.error ? [{ ...record.error, failedAt: record.finishedAt, retriedAt: now }] : [])];
        writeJson(file, { ...record, status: "running", ended: null, error: null, finishedAt: null, resumedAfter });
      }
      const ids = new Set(failed.map((r) => r.id));
      const runs = old.runs.map((r): RunSummary => (ids.has(r.id) ? { ...r, status: "pending", ended: null, error: null } : r));
      const exp: Experiment = { ...old, status: "running", updatedAt: now, finishedAt: null, runs };
      write(exp);
      return { experiment: exp, retried: failed.length };
    },

    /** running → done, once every run has finished. */
    finish(id: string): Experiment {
      const old = read(id);
      const now = new Date().toISOString();
      const exp: Experiment = { ...old, status: "done", finishedAt: now, updatedAt: now };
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
