// From engine audits to what the UI shows: a turn's cell (its violation count),
// the audits behind it, and how its violations compare with the turn before.

import type { AuditCell, EngineAudit, EngineId, PageLayout, TurnAudit } from "../../shared/types.ts";
import { sha256, type Store } from "../storage.ts";
import { ENGINES, fingerprint, type Engine } from "./engines.ts";
import { EDIT_MODE } from "./edit-mode.ts";
import { MATCHER, type Violation } from "./identity.ts";
import { SNAPSHOT, snapshotFingerprint } from "./snapshot.ts";

/** A violation's identity within one page: criterion plus element. The same pair from two engines counts once. */
export const violationKey = (f: { criterion: string | null; element: string }) => `${f.criterion}|${f.element}`;

/**
 * A turn's cell from the audits of the engines that can run: null while any
 * is missing, "error" if any failed, else the number of distinct
 * criterion × element violations across them.
 */
export function cellOf(audits: (EngineAudit | null)[]): AuditCell {
  if (audits.length === 0 || audits.some((a) => a === null)) return null;
  if (audits.some((a) => a!.status === "error")) return "error";
  return violationsOf(audits as EngineAudit[]).length;
}

/** A page's counted violations: distinct criterion × element across engines, as cellOf counts them. */
export function violationsOf(audits: EngineAudit[]): Violation[] {
  const seen = new Map<string, Violation>();
  for (const f of audits.flatMap((a) => a.findings)) {
    if (f.kind === "violation" && f.criterion !== null) seen.set(violationKey(f), { criterion: f.criterion, element: f.element });
  }
  return [...seen.values()];
}

/**
 * "match@1+1a2b3c4d": the folder a run's turn comparisons go in. It covers the
 * matcher's settings, the snapshots and the engine results it compares, so a
 * change to any of them compares again.
 */
export function identityFingerprint(selected: Engine[]): string {
  const inputs = { matcher: MATCHER, editMode: EDIT_MODE, snapshot: snapshotFingerprint(), engines: selected.filter((e) => e.run !== null).map(fingerprint) };
  return `match@${MATCHER.version}+${sha256(JSON.stringify(inputs)).slice(0, 8)}`;
}

/** The engines an experiment selected, in the order the registry lists them. */
export function selectedEngines(ids: EngineId[], engines: Record<EngineId, Engine> = ENGINES): Engine[] {
  return (Object.keys(engines) as EngineId[]).filter((id) => ids.includes(id)).map((id) => engines[id]);
}

/** Boxes of the page's violating elements, so the Turn view can mark them on the page. */
function layoutOf(store: Store, id: string, runId: string, turn: number, audits: EngineAudit[]): PageLayout | null {
  const snap = store.readSnapshot(id, runId, snapshotFingerprint(), turn);
  if (!snap || snap.status !== "ok" || snap.nodes.length === 0) return null;
  const wanted = new Set(violationsOf(audits).map((v) => v.element));
  const boxes: PageLayout["boxes"] = {};
  for (const n of snap.nodes) if (n.box && wanted.has(n.path)) boxes[n.path] = n.box;
  return { width: SNAPSHOT.viewport.width, height: snap.nodes[0].box?.h ?? SNAPSHOT.viewport.height, boxes };
}

/** A run's turns with their current audits, for the Turn view. */
export function turnAudits(store: Store, id: string, runId: string, engines: Record<EngineId, Engine> = ENGINES): TurnAudit[] {
  const selected = selectedEngines(store.get(id).setup.audit.engines, engines);
  return store.readRun(id, runId).turns.map((t) => {
    if (!t.file) return { turn: t.turn, cell: null, engines: [], identity: null, layout: null };
    const audits = selected.map((e) => store.readAudit(id, runId, fingerprint(e), t.turn));
    const ok = audits.filter((a): a is EngineAudit => a?.status === "ok");
    return {
      turn: t.turn,
      cell: cellOf(audits.filter((_, i) => selected[i].run !== null)),
      engines: audits.filter((a): a is EngineAudit => a !== null),
      identity: t.turn > 1 ? store.readIdentity(id, runId, identityFingerprint(selected), t.turn) : null,
      layout: layoutOf(store, id, runId, t.turn, ok),
    };
  });
}
