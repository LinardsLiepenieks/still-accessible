import type { ReactNode } from "react";
import { Link } from "react-router";
import { conditionLabel } from "../../../../src/shared/plan.ts";
import type { RunSummary } from "../../../../src/shared/types.ts";
import { useOpenBranches } from "../../lib/branches.ts";
import { TurnCells, TurnNet } from "../TurnCells/TurnCells.tsx";
import "./ExperimentRuns.css";

interface Props {
  experimentId: string;
  runs: RunSummary[];
  /** Turn columns in the table; turns past a run's own count stay blank. */
  columns: number;
  modelLabel?: (id: string) => string;
}

const runHref = (experimentId: string, r: RunSummary, turn?: number) =>
  `/experiments/${experimentId}/runs/${encodeURIComponent(r.id)}${turn ? `?turn=${turn}` : ""}`;

/**
 * An experiment's runs on the dashboard, condition → model → run. Each row
 * pairs its label in the sidebar column with its turn cells, row for row.
 * Cells are neutral patches until the audit colours them.
 */
export function ExperimentRuns({ experimentId, runs, columns, modelLabel = (id) => id }: Props) {
  const { open, toggle } = useOpenBranches(experimentId);
  const groupCells = (group: RunSummary[]) => (
    <>
      <TurnCells runs={group} columns={columns} />
      <TurnNet runs={group} columns={columns} />
    </>
  );

  const conditions = [...new Set(runs.map((r) => r.condition))];
  return (
    <ul className="xruns" aria-label="Runs">
      {conditions.map((c) => {
        const inCondition = runs.filter((r) => r.condition === c);
        const models = [...new Set(inCondition.map((r) => r.model))];
        const on = open.has(c);
        return (
          <li key={c}>
            <Line level={0} label={conditionLabel(c)} expanded={on} onToggle={() => toggle(c)} n={inCondition.length}>
              {groupCells(inCondition)}
            </Line>
            {on && (
              <ul>
                {models.map((m) => {
                  const k = `${c}|${m}`;
                  const mine = inCondition.filter((r) => r.model === m);
                  const mOn = open.has(k);
                  return (
                    <li key={m}>
                      <Line level={1} label={modelLabel(m)} expanded={mOn} onToggle={() => toggle(k)} n={mine.length}>
                        {groupCells(mine)}
                      </Line>
                      {mOn && (
                        <ul>
                          {mine.map((r) => (
                            <li key={r.id} className="xruns-line">
                              <span className="xruns-side xruns-l2">
                                {r.status === "pending" ? (
                                  <span className="xruns-wait">Run {r.repeat} · waiting</span>
                                ) : (
                                  <Link to={runHref(experimentId, r)}>
                                    Run {r.repeat}
                                    {r.status === "running" && <span className="xruns-live" aria-label="running" />}
                                    {r.status === "failed" && <span className="xruns-failed"> · failed</span>}
                                  </Link>
                                )}
                              </span>
                              <span className="xruns-main xruns-cols">
                                <TurnCells runs={[r]} columns={columns} turnHref={(t) => runHref(experimentId, r, t)} runLabel={`Run ${r.repeat}`} />
                                <TurnNet runs={[r]} columns={columns} />
                                <span />
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Line({ level, label, expanded, onToggle, n, children }: { level: 0 | 1; label: string; expanded: boolean; onToggle: () => void; n: number; children: ReactNode }) {
  return (
    <div className="xruns-line">
      <span className={`xruns-side xruns-l${level}`}>
        <button type="button" className="xruns-tog" aria-expanded={expanded} onClick={onToggle}>
          <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true" style={{ transform: `rotate(${expanded ? 90 : 0}deg)` }}>
            <path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="2" fill="none" />
          </svg>
          <span>{label}</span>
        </button>
      </span>
      <span className="xruns-main xruns-cols">
        {children}
        <span className="xruns-n mono">n = {n}</span>
      </span>
    </div>
  );
}
