import { Link } from "react-router";
import type { ExperimentSummary } from "../../../../src/shared/types.ts";
import { formula } from "../../../../src/shared/plan.ts";
import { statusText } from "../../lib/summary.ts";
import { Button } from "../Button/Button.tsx";
import { DriftKey } from "../DriftKey/DriftKey.tsx";
import { SidebarExperiment } from "../SidebarExperiment/SidebarExperiment.tsx";
import { SidebarHeader } from "../SidebarHeader/SidebarHeader.tsx";
import "./Dashboard.css";

const TURNS = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9"];

/**
 * The Experiments screen. The sidebar is laid out row by row here, so each
 * experiment's name lines up with its cells in the table.
 */
export function Dashboard({ experiments }: { experiments: ExperimentSummary[] }) {
  return (
    <div className="dash">
      <div className="dash-line">
        <div className="dash-side">
          <SidebarHeader />
        </div>
        <header className="dash-main dash-head">
          <h1>Experiments</h1>
          <DriftKey />
        </header>
      </div>

      <div className="dash-line dash-rule">
        <div className="dash-side cap dash-colhead">Experiment</div>
        <div className="dash-main dash-cols cap dash-colhead dash-colhead-main" aria-hidden="true">
          {TURNS.map((t) => (
            <span key={t} className="dash-c">{t}</span>
          ))}
          <span className="dash-r">Net</span>
          <span className="dash-r">Runs</span>
        </div>
      </div>

      <ul className="dash-list" aria-label="Experiments">
        {experiments.map((e) => (
          <li key={e.id} className="dash-line dash-rule">
            <div className="dash-side">
              <SidebarExperiment name={e.title} status={statusText(e)} medians={[]} to={`/experiments/${e.id}`} running={e.status === "running"} />
            </div>
            <div className="dash-main dash-row">
              {e.status === "draft" && (
                <>
                  <span>
                    Draft · <span className="mono dash-formula">{formula(e.plan)}</span>
                  </span>
                  <Button to={`/experiments/${e.id}`}>Start experiment</Button>
                </>
              )}
              {e.status === "queued" && (
                <span className="dash-muted">
                  Queued · <span className="mono dash-formula">{formula(e.plan)}</span>
                </span>
              )}
            </div>
          </li>
        ))}
        {experiments.length === 0 && (
          <li className="dash-line dash-rule">
            <div className="dash-side" />
            <div className="dash-main dash-row dash-muted">
              No experiments yet. <Link to="/new">Start one</Link>.
            </div>
          </li>
        )}
      </ul>

      <div className="dash-line dash-rule dash-fill">
        <nav className="dash-side dash-lib" aria-label="Library">
          <Link to="/models">Models and API keys</Link>
        </nav>
        <div className="dash-main" />
      </div>
    </div>
  );
}
