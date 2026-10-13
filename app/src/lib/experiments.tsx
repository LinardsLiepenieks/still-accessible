// The experiment list, shared by the sidebar and the dashboard, refreshed after saves.

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { ExperimentSummary } from "../../../src/shared/types.ts";
import { api } from "./api.ts";

interface Ctx {
  experiments: ExperimentSummary[];
  loaded: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const ExperimentsContext = createContext<Ctx | null>(null);

export function ExperimentsProvider({ children }: { children: ReactNode }) {
  const [experiments, setExperiments] = useState<ExperimentSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      setExperiments(await api.experiments());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);
  return <ExperimentsContext.Provider value={{ experiments, loaded, error, refresh }}>{children}</ExperimentsContext.Provider>;
}

export function useExperiments(): Ctx {
  const c = useContext(ExperimentsContext);
  if (!c) throw new Error("useExperiments outside ExperimentsProvider");
  return c;
}
