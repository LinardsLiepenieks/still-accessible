// Exports experiments as two CSVs for analysis (Ch5): one row per run × turn,
// and one row per run × turn × violation. Reads the stored audits and turn
// comparisons; nothing is recomputed, so run it after the audit worker is done.
//
//   npm run export                      every experiment
//   npm run export -- <id> [<id> …]     only these
//
// Writes .still-accessible/exports/<timestamp>/turns.csv and violations.csv.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EngineAudit } from "./shared/types.ts";
import { findModel } from "./server/agents/catalog.ts";
import { ENGINES, fingerprint } from "./server/audit/engines.ts";
import { cellOf, identityFingerprint, selectedEngines, violationKey } from "./server/audit/summarize.ts";
import { createStore } from "./server/storage.ts";

const data = process.env.SA_DATA_DIR ?? join(import.meta.dirname, "../.still-accessible");
const store = createStore(data);
const wanted = process.argv.slice(2);
const experiments = store.list().filter((e) => wanted.length === 0 || wanted.includes(e.id));

const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: Record<string, unknown>[]) => (rows.length ? [Object.keys(rows[0]).join(","), ...rows.map((r) => Object.values(r).map(cell).join(","))].join("\n") + "\n" : "");

const turns: Record<string, unknown>[] = [];
const violations: Record<string, unknown>[] = [];

for (const summary of experiments) {
  const exp = store.get(summary.id);
  const selected = selectedEngines(exp.setup.audit.engines, ENGINES);
  const running = selected.filter((e) => e.run !== null);
  const fp = identityFingerprint(selected);
  for (const run of exp.runs) {
    if (run.turnsDone === 0) continue;
    const record = store.readRun(exp.id, run.id);
    const common = {
      experiment: exp.id,
      run: run.id,
      agent: findModel(run.model)?.agent ?? "",
      model: run.model,
      condition: run.condition,
      feedback: exp.setup.feedback,
      brief: exp.setup.brief?.sourceName ?? "",
      repeat: run.repeat,
      ended: run.ended ?? run.status,
    };
    for (const t of record.turns) {
      const audits = t.file ? running.map((e) => store.readAudit(exp.id, run.id, fingerprint(e), t.turn)) : [];
      const count = t.file ? cellOf(audits) : null;
      const identity = t.turn > 1 ? store.readIdentity(exp.id, run.id, fp, t.turn) : null;
      const states = new Map<string, number>();
      for (const v of identity?.status === "ok" ? identity.violations : []) states.set(v.state, (states.get(v.state) ?? 0) + 1);
      turns.push({
        ...common,
        turn: t.turn,
        violations: count,
        carried: identity ? (states.get("unchanged") ?? 0) : "",
        newOnNewElement: identity ? (states.get("new-element") ?? 0) : "",
        newOnExistingElement: identity ? (states.get("new-existing") ?? 0) : "",
        fixed: identity ? (states.get("fixed") ?? 0) : "",
        removed: identity ? (states.get("removed") ?? 0) : "",
        pageMode: identity?.page?.mode ?? "",
        retained: identity?.page ? identity.page.retained.toFixed(3) : "",
        pageChanged: t.review ? t.pageChanged || t.review.pageChanged : t.pageChanged,
        ms: t.ms,
        inputTokens: t.usage.inputTokens + (t.review?.usage.inputTokens ?? 0),
        outputTokens: t.usage.outputTokens + (t.review?.usage.outputTokens ?? 0),
        // An attempt failed before this turn's page: within the run, or before a Retry failed runs.
        // Codex can't fork a resumed thread, so its thread may hold the failed attempt.
        retried: t.attempts > 1 || (t.review?.attempts ?? 1) > 1 || (record.resumedAfter ?? []).some((f) => f.turn === t.turn),
      });

      if (count === null || count === "error") continue;
      // Which engines found each counted violation, and how it compares with the turn before.
      const engines = new Map<string, Set<string>>();
      for (const a of audits as EngineAudit[])
        for (const f of a.findings) if (f.kind === "violation" && f.criterion !== null) engines.set(violationKey(f), (engines.get(violationKey(f)) ?? new Set()).add(f.engine));
      const changes = new Map((identity?.status === "ok" ? identity.violations : []).filter((v) => v.state !== "fixed" && v.state !== "removed").map((v) => [violationKey(v), v]));
      for (const [key, found] of engines) {
        const [criterion, element] = [key.slice(0, key.indexOf("|")), key.slice(key.indexOf("|") + 1)];
        const c = changes.get(key);
        violations.push({
          ...common,
          turn: t.turn,
          criterion,
          element,
          engines: [...found].sort().join(" "),
          state: t.turn === 1 ? "first-turn" : (c?.state ?? ""),
          since: t.turn === 1 ? 1 : (c?.since ?? ""),
          matchedHow: c?.matchedHow ?? "",
          pageMode: identity?.page?.mode ?? "",
        });
      }
      // Fixed and removed violations belong to the turn before; they're listed here, on the turn that lost them.
      for (const v of identity?.status === "ok" ? identity.violations : [])
        if (v.state === "fixed" || v.state === "removed")
          violations.push({ ...common, turn: t.turn, criterion: v.criterion, element: v.element, engines: "", state: v.state, since: v.since, matchedHow: v.matchedHow ?? "", pageMode: identity?.page?.mode ?? "" });
    }
  }
}

const out = join(data, "exports", new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "turns.csv"), csv(turns));
writeFileSync(join(out, "violations.csv"), csv(violations));
console.log(`${experiments.length} experiments: ${turns.length} turns, ${violations.length} violation rows → ${out}`);
