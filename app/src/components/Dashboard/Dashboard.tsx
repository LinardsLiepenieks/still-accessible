import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { Link } from "react-router";
import type { ExperimentSummary, RunSummary } from "../../../../src/shared/types.ts";
import { conditionLabel, counted, formula } from "../../../../src/shared/plan.ts";
import { api } from "../../lib/api.ts";
import { statusText } from "../../lib/summary.ts";
import { Button } from "../Button/Button.tsx";
import { DriftKey } from "../DriftKey/DriftKey.tsx";
import { ExperimentRuns } from "../ExperimentRuns/ExperimentRuns.tsx";
import { SidebarExperiment } from "../SidebarExperiment/SidebarExperiment.tsx";
import { SidebarHeader } from "../SidebarHeader/SidebarHeader.tsx";
import "./Dashboard.css";

/** The table shows at least nine turns, the length of the thesis runs. */
const MIN_TURNS = 9;

/** Where the list was scrolled, so coming back from a run lands in the same place. */
let lastScroll = 0;

/**
 * The Experiments screen. The sidebar is laid out row by row here, so each
 * experiment's name lines up with its cells in the table.
 */
export function Dashboard({ experiments, modelLabel }: { experiments: ExperimentSummary[]; modelLabel?: (id: string) => string }) {
  const columns = Math.max(MIN_TURNS, ...experiments.flatMap((e) => e.runs.map((r) => r.turnsTotal)));
  const scroller = useRef<HTMLDivElement>(null);
  const hasList = experiments.length > 0;
  useLayoutEffect(() => {
    if (hasList && scroller.current) scroller.current.scrollTop = lastScroll;
  }, [hasList]);
  return (
    <div className="dash" style={{ "--dash-turns": columns } as CSSProperties}>
      <div className="dash-line dash-fixed">
        <div className="dash-side">
          <SidebarHeader />
        </div>
        <header className="dash-main dash-head">
          <h1>Experiments</h1>
          <DriftKey />
        </header>
      </div>

      <div className="dash-line dash-rule dash-fixed">
        <div className="dash-side cap dash-colhead">Experiment</div>
        <div className="dash-main dash-cols cap dash-colhead dash-colhead-main" aria-hidden="true">
          {Array.from({ length: columns }, (_, i) => (
            <span key={i} className="dash-c">
              t{i + 1}
            </span>
          ))}
          <span className="dash-r">Net</span>
          <span className="dash-r">Runs</span>
        </div>
      </div>

      <div className="dash-scroll" ref={scroller} onScroll={(e) => (lastScroll = e.currentTarget.scrollTop)}>
        <ul className="dash-list" aria-label="Experiments">
          {experiments.map((e) => (
            <li key={e.id} className="dash-rule">
              <div className="dash-line">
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
                  {e.status === "running" && <span>Running</span>}
                  {e.status === "done" && (
                    <span className="dash-done">
                      <span className="dash-muted">
                        Done · <span className="mono dash-formula">{counted(e.runCount, "run")}</span>
                      </span>
                      <Warnings runs={e.runs} />
                      {e.failedCount > 0 && (
                        <Button variant="text" onClick={() => void api.retry(e.id).catch((err) => window.alert(String(err.message)))}>
                          Retry failed runs
                        </Button>
                      )}
                    </span>
                  )}
                </div>
              </div>
              {e.runs.length > 0 && <ExperimentRuns experimentId={e.id} runs={e.runs} columns={columns} modelLabel={modelLabel} />}
              {e.status === "running" && <Progress e={e} modelLabel={modelLabel} />}
              <div className="dash-line dash-gap" aria-hidden="true">
                <div className="dash-side" />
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
        <div className="dash-line dash-rule dash-fill" aria-hidden="true">
          <div className="dash-side" />
        </div>
      </div>

      <footer className="dash-line dash-rule dash-fixed">
        <nav className="dash-side dash-lib" aria-label="Library">
          <Link to="/agents">Agents</Link>
        </nav>
        <div className="dash-main" />
      </footer>
    </div>
  );
}

const STOPPED: Partial<Record<NonNullable<RunSummary["ended"]>, string>> = {
  refusal: "refused",
  max_tokens: "hit the output limit",
  no_html: "no page in reply",
  other_stop: "stopped",
};

/** Under "Done": runs that failed or stopped before their last turn, or "No warnings". */
function Warnings({ runs }: { runs: RunSummary[] }) {
  const failed = runs.filter((r) => r.status === "failed").length;
  const stopped = Object.entries(STOPPED).flatMap(([end, text]) => {
    const n = runs.filter((r) => r.status === "done" && r.ended === end).length;
    return n ? [`${counted(n, "run")} ${text}`] : [];
  });
  const items = [...(failed ? [`${counted(failed, "run")} failed`] : []), ...stopped];
  return items.length === 0 ? <span className="dash-ok">No warnings</span> : <span className="dash-warn">{items.join(" · ")}</span>;
}

/** Under a running experiment: a progress bar and what is being generated now. */
function Progress({ e, modelLabel = (id) => id }: { e: ExperimentSummary; modelLabel?: (id: string) => string }) {
  const now = e.runs.filter((r) => r.status === "running");
  const total = e.runs.length || e.plan.runs;
  return (
    <div className="dash-line">
      <div className="dash-side" />
      <div className="dash-main dash-progress">
        <div className="dash-bar" aria-hidden="true">
          <div
            style={{
              width: `${total ? Math.round((e.runCount / total) * 100) : 0}%`,
            }}
          />
        </div>
        <span className="dash-now">
          <span className="mono dash-muted">
            {e.runCount} / {total} runs
            {e.failedCount ? ` · ${e.failedCount} failed` : ""}
          </span>
          {now.length > 0 && (
            <>
              {" · Now: "}
              {now.map((r) => `${modelLabel(r.model)} · ${conditionLabel(r.condition, { short: true })} · run ${r.repeat} · turn ${r.turnsDone + 1} of ${r.turnsTotal}`).join("; ")}
            </>
          )}
        </span>
      </div>
    </div>
  );
}
