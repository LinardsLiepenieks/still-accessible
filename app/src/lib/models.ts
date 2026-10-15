import { useEffect, useState } from "react";
import { api } from "./api.ts";

export interface ModelLabels {
  /** "Haiku 5.5 · Claude Code (subscription)". */
  full: (id: string) => string;
  /** "Haiku 5.5", for the sidebar tree and titles. */
  short: (id: string) => string;
}

/** Model id → its labels, from the provider list. Falls back to the id. */
export function useModelLabels(): ModelLabels {
  const [labels, setLabels] = useState<Map<string, { full: string; short: string }>>(new Map());
  useEffect(() => {
    api.providers().then(
      (ps) => setLabels(new Map(ps.flatMap((p) => p.models.map((m) => [m.id, { full: `${m.label} · ${p.label}`, short: m.label }] as const)))),
      () => {},
    );
  }, []);
  return { full: (id) => labels.get(id)?.full ?? id, short: (id) => labels.get(id)?.short ?? id };
}
