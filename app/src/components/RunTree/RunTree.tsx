import { Link } from "react-router";
import { conditionLabel } from "../../../../src/shared/plan.ts";
import type { RunSummary } from "../../../../src/shared/types.ts";
import { useOpenBranches } from "../../lib/branches.ts";
import "./RunTree.css";

interface Props {
  experimentId: string;
  runs: RunSummary[];
  /** The run on screen; its branch starts open and its row is marked. */
  currentRunId?: string;
  modelLabel?: (id: string) => string;
}

/** An experiment's runs as condition → model → run, under its name in the sidebar. */
export function RunTree({ experimentId, runs, currentRunId, modelLabel = (id) => id }: Props) {
  const current = runs.find((r) => r.id === currentRunId);
  const { open, toggle } = useOpenBranches(experimentId, current ? [current.condition, `${current.condition}|${current.model}`] : []);

  const conditions = [...new Set(runs.map((r) => r.condition))];
  return (
    <ul className="rtree" aria-label="Runs">
      {conditions.map((c) => {
        const models = [...new Set(runs.filter((r) => r.condition === c).map((r) => r.model))];
        const on = open.has(c);
        return (
          <li key={c}>
            <Row level={0} label={conditionLabel(c)} expanded={on} onToggle={() => toggle(c)} />
            {on && (
              <ul>
                {models.map((m) => {
                  const k = `${c}|${m}`;
                  const mOn = open.has(k);
                  const mine = runs.filter((r) => r.condition === c && r.model === m);
                  return (
                    <li key={m}>
                      <Row level={1} label={modelLabel(m)} expanded={mOn} onToggle={() => toggle(k)} />
                      {mOn && (
                        <ul>
                          {mine.map((r) => (
                            <li key={r.id} className="rtree-row rtree-run" aria-current={r.id === currentRunId ? "true" : undefined}>
                              {r.status === "pending" ? (
                                <span className="rtree-wait">Run {r.repeat} · waiting</span>
                              ) : (
                                <Link to={`/experiments/${experimentId}/runs/${encodeURIComponent(r.id)}`} aria-current={r.id === currentRunId ? "page" : undefined}>
                                  Run {r.repeat}
                                  {r.status === "running" && <span className="rtree-live" aria-label="running" />}
                                  {r.status === "failed" && <span className="rtree-failed"> · failed</span>}
                                </Link>
                              )}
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

function Row({ level, label, expanded, onToggle }: { level: 0 | 1; label: string; expanded: boolean; onToggle: () => void }) {
  return (
    <div className={`rtree-row rtree-l${level}`}>
      <button type="button" className="rtree-tog" aria-expanded={expanded} onClick={onToggle}>
        <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true" style={{ transform: `rotate(${expanded ? 90 : 0}deg)` }}>
          <path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="2" fill="none" />
        </svg>
        <span>{label}</span>
      </button>
    </div>
  );
}
