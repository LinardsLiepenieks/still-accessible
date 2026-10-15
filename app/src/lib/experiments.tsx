// The experiment list, shared by the sidebar and the dashboard, refreshed after saves
// and every few seconds while an experiment is queued or running.

import { createContext, useContext, type ReactNode } from "react";
import type { ExperimentSummary } from "../../../src/shared/types.ts";
import { api } from "./api.ts";
import { usePolling } from "./polling.ts";

interface Ctx {
  experiments: ExperimentSummary[];
  loaded: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const ExperimentsContext = createContext<Ctx | null>(null);

const active = (list: ExperimentSummary[]) => list.some((e) => e.status === "queued" || e.status === "running");

export function ExperimentsProvider({ children }: { children: ReactNode }) {
  const { data, error, reload } = usePolling(api.experiments, active, []);
  const value: Ctx = {
    experiments: data ?? [],
    loaded: data !== null || error !== null,
    error: error === null ? null : error instanceof Error ? error.message : String(error),
    refresh: reload,
  };
  return <ExperimentsContext.Provider value={value}>{children}</ExperimentsContext.Provider>;
}

export function useExperiments(): Ctx {
  const c = useContext(ExperimentsContext);
  if (!c) throw new Error("useExperiments outside ExperimentsProvider");
  return c;
}
