// The audit queue. It looks for turn pages without a current audit from each
// engine their experiment selected (or without a snapshot for matching),
// audits them a few at a time in one shared Chromium, saves each result, and
// updates the turn's cell in experiment.json. Then it compares each turn's
// violations with the turn before's, in turn order (identity.ts).
// Generation never waits on it: the runner only wakes it after each turn.
// It runs in the process holding runner.lock, so it's the only writer.

import { createHash } from "node:crypto";
import { chromium, type Browser } from "playwright";
import type { DomSnapshot, EngineAudit, EngineId, TurnIdentity } from "../../shared/types.ts";
import type { Store } from "../storage.ts";
import { ENGINES, fingerprint, type Engine } from "./engines.ts";
import { compareViolations, MATCHER, matchElements } from "./identity.ts";
import { pageChange } from "./edit-mode.ts";
import { domSnapshotter, type Snapshotter } from "./snapshot.ts";
import { cellOf, identityFingerprint, selectedEngines, violationsOf } from "./summarize.ts";

interface Job {
  id: string;
  runId: string;
  turn: number;
  file: string;
  /** An engine to audit with, or null for the page snapshot. */
  engine: Engine | null;
}

interface Options {
  store: Store;
  engines?: Record<EngineId, Engine>;
  snapshotter?: Snapshotter;
  concurrency?: number;
  launch?: () => Promise<Browser>;
  log?: (msg: string) => void;
}

export function createAuditor({ store, engines = ENGINES, snapshotter = domSnapshotter, concurrency = 2, launch = () => chromium.launch(), log = (m) => console.log(`[audit] ${m}`) }: Options) {
  let busy = false;
  let again = false;

  /** Every page missing a current audit, and every turn whose cell is out of date. */
  function sweep(): { jobs: Job[]; stale: { id: string; runId: string; turn: number; engines: Engine[] }[] } {
    const jobs: Job[] = [];
    const stale: { id: string; runId: string; turn: number; engines: Engine[] }[] = [];
    for (const summary of store.list()) {
      if (summary.runs.length === 0) continue;
      const selected = selectedEngines(store.get(summary.id).setup.audit.engines, engines);
      for (const run of summary.runs) {
        if (run.turnsDone === 0) continue;
        for (const t of store.readRun(summary.id, run.id).turns) {
          if (!t.file) continue;
          const missing = selected.filter((e) => !store.hasAudit(summary.id, run.id, fingerprint(e), t.turn));
          for (const engine of missing) jobs.push({ id: summary.id, runId: run.id, turn: t.turn, file: t.file, engine });
          if (!store.readSnapshot(summary.id, run.id, snapshotter.fingerprint, t.turn)) jobs.push({ id: summary.id, runId: run.id, turn: t.turn, file: t.file, engine: null });
          if (missing.length === 0 && (run.audit?.[t.turn - 1] ?? null) === null) stale.push({ id: summary.id, runId: run.id, turn: t.turn, engines: selected });
        }
      }
    }
    return { jobs, stale };
  }

  function updateCell(id: string, runId: string, turn: number, selected: Engine[]): void {
    const audits = selected.filter((e) => e.run !== null).map((e) => store.readAudit(id, runId, fingerprint(e), turn));
    store.setAuditCell(id, runId, turn, cellOf(audits));
  }

  async function snapshotOne(job: Job, browser: () => Promise<Browser>): Promise<void> {
    const html = store.readPage(job.id, job.runId, job.file);
    if (html === null) return;
    const started = Date.now();
    const base = { schema: 1 as const, fingerprint: snapshotter.fingerprint, turn: job.turn, file: job.file, pageSha256: createHash("sha256").update(html).digest("hex") };
    let snapshot: DomSnapshot;
    const b = await browser();
    try {
      const nodes = await snapshotter.take(b, html);
      snapshot = { ...base, status: "ok", error: null, nodes, takenAt: new Date().toISOString(), ms: Date.now() - started };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log(`${job.id} ${job.runId} turn ${job.turn} snapshot failed: ${message}`);
      snapshot = { ...base, status: "error", error: message, nodes: [], takenAt: new Date().toISOString(), ms: Date.now() - started };
    }
    store.saveSnapshot(job.id, job.runId, snapshot);
  }

  /**
   * Compares each turn with the one before, in order, so a violation's first
   * turn follows the chain. Stops at the first turn whose inputs aren't all in.
   */
  function compareTurns(): void {
    for (const summary of store.list()) {
      const selected = selectedEngines(store.get(summary.id).setup.audit.engines, engines);
      const running = selected.filter((e) => e.run !== null);
      const fp = identityFingerprint(selected);
      for (const run of summary.runs) {
        if (run.turnsDone < 2) continue;
        const turns = store.readRun(summary.id, run.id).turns;
        for (const t of turns.slice(1)) {
          if (store.readIdentity(summary.id, run.id, fp, t.turn)) continue;
          const prev = turns[t.turn - 2];
          if (!t.file || !prev.file) break;
          const inputs = [prev.turn, t.turn].map((n) => ({
            audits: running.map((e) => store.readAudit(summary.id, run.id, fingerprint(e), n)),
            snapshot: store.readSnapshot(summary.id, run.id, snapshotter.fingerprint, n),
          }));
          if (inputs.some((i) => !i.snapshot || i.audits.some((a) => a === null))) break;
          const started = Date.now();
          const failed = inputs.flatMap((i, k) => [
            ...(i.snapshot!.status === "error" ? [`turn ${k ? t.turn : prev.turn}'s snapshot failed`] : []),
            ...i.audits.filter((a) => a!.status === "error").map((a) => `turn ${a!.turn}'s ${a!.engine} audit failed`),
          ]);
          const base = { schema: 1 as const, fingerprint: fp, config: MATCHER, turn: t.turn, matchedAt: new Date().toISOString() };
          let identity: TurnIdentity;
          if (failed.length > 0) {
            identity = { ...base, status: "error", error: `${failed.join("; ")}.`, elements: { before: 0, after: 0, identical: 0, matched: 0 }, matches: [], violations: [], ms: 0 };
          } else {
            const [b, a] = inputs;
            const matching = matchElements(b.snapshot!.nodes, a.snapshot!.nodes);
            const prevIdentity = prev.turn > 1 ? store.readIdentity(summary.id, run.id, fp, prev.turn) : null;
            const since = new Map((prevIdentity?.violations ?? []).filter((v) => v.state !== "fixed" && v.state !== "removed").map((v) => [`${v.criterion}|${v.element}`, v.since]));
            const violations = compareViolations(t.turn, violationsOf(b.audits as EngineAudit[]), violationsOf(a.audits as EngineAudit[]), matching, since);
            const pages = [store.readPage(summary.id, run.id, prev.file), store.readPage(summary.id, run.id, t.file)];
            const page = pages[0] !== null && pages[1] !== null ? pageChange(pages[0], pages[1]) : null;
            identity = { ...base, status: "ok", error: null, elements: matching.elements, matches: matching.matches, violations, page, ms: Date.now() - started };
          }
          store.saveIdentity(summary.id, run.id, identity);
        }
      }
    }
  }

  async function auditOne(job: Job & { engine: Engine }, browser: () => Promise<Browser>): Promise<void> {
    const html = store.readPage(job.id, job.runId, job.file);
    if (html === null) return;
    const { engine } = job;
    const started = Date.now();
    const base = {
      schema: 1 as const,
      engine: engine.id,
      engineVersion: engine.version,
      fingerprint: fingerprint(engine),
      config: engine.config,
      turn: job.turn,
      file: job.file,
      pageSha256: createHash("sha256").update(html).digest("hex"),
      viewport: engine.viewport,
    };
    let audit: EngineAudit;
    if (!engine.run) {
      audit = { ...base, status: "unavailable", error: `${engine.id} isn't in the harness yet.`, externalRequests: [], pageErrors: [], findings: [], auditedAt: new Date().toISOString(), ms: 0 };
    } else {
      // Outside the try: no browser means no audit at all, not a failed audit of this page.
      const b = await browser();
      try {
        const r = await engine.run(b, html);
        audit = { ...base, status: "ok", error: null, ...r, auditedAt: new Date().toISOString(), ms: Date.now() - started };
      } catch (err) {
        // Saved as the result, so the page isn't silently dropped; a new fingerprint retries it.
        const message = err instanceof Error ? err.message : String(err);
        log(`${job.id} ${job.runId} turn ${job.turn} ${engine.id} failed: ${message}`);
        audit = { ...base, status: "error", error: message, externalRequests: [], pageErrors: [], findings: [], auditedAt: new Date().toISOString(), ms: Date.now() - started };
      }
    }
    store.saveAudit(job.id, job.runId, audit);
  }

  async function drain(): Promise<void> {
    const { jobs, stale } = sweep();
    for (const s of stale) updateCell(s.id, s.runId, s.turn, s.engines);
    if (jobs.length === 0) return compareTurns();
    log(`${jobs.length} page audits and snapshots to do`);

    const chrome: { open: Promise<Browser> | null } = { open: null };
    const browser = () => (chrome.open ??= launch());
    try {
      const queue = [...jobs];
      await Promise.all(
        Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
          for (let job = queue.shift(); job; job = queue.shift()) {
            if (!job.engine) {
              await snapshotOne(job, browser);
              continue;
            }
            await auditOne({ ...job, engine: job.engine }, browser);
            const selected = selectedEngines(store.get(job.id).setup.audit.engines, engines);
            updateCell(job.id, job.runId, job.turn, selected);
          }
        }),
      );
    } finally {
      await chrome.open?.then((b) => b.close(), () => {});
    }
    compareTurns();
    log("done");
  }

  return {
    /** Audits everything missing. Safe to call any time; a call while busy is picked up after. */
    async kick(): Promise<void> {
      if (busy) {
        again = true;
        return;
      }
      busy = true;
      try {
        do {
          again = false;
          await drain();
        } while (again);
      } catch (err) {
        log(`stopped: ${err instanceof Error ? err.stack : err}`);
      } finally {
        busy = false;
      }
    },
  };
}

export type Auditor = ReturnType<typeof createAuditor>;
