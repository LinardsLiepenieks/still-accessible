// From engine audits to what the UI shows: a turn's cell (its violation count)
// and the audits behind it.

import type { AuditCell, EngineAudit, EngineId, TurnAudit } from "../../shared/types.ts";
import type { Store } from "../storage.ts";
import { ENGINES, fingerprint, type Engine } from "./engines.ts";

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
  const keys = new Set(audits.flatMap((a) => a!.findings.filter((f) => f.kind === "violation" && f.criterion !== null).map(violationKey)));
  return keys.size;
}

/** The engines an experiment selected, in the order the registry lists them. */
export function selectedEngines(ids: EngineId[], engines: Record<EngineId, Engine> = ENGINES): Engine[] {
  return (Object.keys(engines) as EngineId[]).filter((id) => ids.includes(id)).map((id) => engines[id]);
}

/** A run's turns with their current audits, for the Turn view. */
export function turnAudits(store: Store, id: string, runId: string, engines: Record<EngineId, Engine> = ENGINES): TurnAudit[] {
  const selected = selectedEngines(store.get(id).setup.audit.engines, engines);
  return store.readRun(id, runId).turns.map((t) => {
    if (!t.file) return { turn: t.turn, cell: null, engines: [] };
    const audits = selected.map((e) => store.readAudit(id, runId, fingerprint(e), t.turn));
    return {
      turn: t.turn,
      cell: cellOf(audits.filter((_, i) => selected[i].run !== null)),
      engines: audits.filter((a): a is EngineAudit => a !== null),
    };
  });
}
