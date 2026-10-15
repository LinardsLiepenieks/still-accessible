import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ExperimentSummary } from "../../../../src/shared/types.ts";
import { statusText } from "../../lib/summary.ts";
import { SidebarHeader } from "../SidebarHeader/SidebarHeader.tsx";
import { SidebarExperiment } from "../SidebarExperiment/SidebarExperiment.tsx";
import "./Sidebar.css";

interface Props {
  experiments: ExperimentSummary[];
  currentId?: string;
  page?: "new" | "models" | null;
  /** Shown under the current experiment: its run tree. */
  currentTree?: ReactNode;
}

/** The sidebar every screen shares. The dashboard lays the same parts out row by row instead. */
export function Sidebar({ experiments, currentId, page = null, currentTree }: Props) {
  return (
    <aside className="sb" aria-label="Experiments">
      <SidebarHeader newCurrent={page === "new"} />
      <div className="sb-label cap">Experiment</div>
      <ul className="sb-list">
        {experiments.map((e) => (
          <li key={e.id}>
            <SidebarExperiment
              name={e.title}
              status={statusText(e)}
              medians={[]}
              to={`/experiments/${e.id}`}
              running={e.status === "running"}
              current={e.id === currentId}
            />
            {e.id === currentId && currentTree}
            <div className="sb-gap" />
          </li>
        ))}
      </ul>
      <nav className="sb-lib" aria-label="Library">
        <Link to="/models" aria-current={page === "models" ? "page" : undefined}>
          Models and API keys
        </Link>
      </nav>
    </aside>
  );
}
