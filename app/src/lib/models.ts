import { useEffect, useState } from "react";
import { api } from "./api.ts";

export interface ModelLabels {
  /** "Opus 5.5 · Claude Code". */
  full: (id: string) => string;
  /** "Opus 5.5", for the sidebar tree and titles. */
  short: (id: string) => string;
}

/** Model id → its labels, from the agent list. Falls back to the id. */
export function useModelLabels(): ModelLabels {
  const [labels, setLabels] = useState<Map<string, { full: string; short: string }>>(new Map());
  useEffect(() => {
    api.agents().then(
      (as) => setLabels(new Map(as.flatMap((a) => a.models.map((m) => [m.id, { full: `${m.label} · ${a.label}`, short: m.label }] as const)))),
      () => {},
    );
  }, []);
  return { full: (id) => labels.get(id)?.full ?? id, short: (id) => labels.get(id)?.short ?? id };
}
