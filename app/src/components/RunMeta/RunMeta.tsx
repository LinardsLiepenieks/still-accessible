import { conditionLabel } from "../../../../src/shared/plan.ts";
import type { RunRecord } from "../../../../src/shared/types.ts";
import "./RunMeta.css";

/** How the run was produced: the facts its run.json records, as a list. */
export function RunMeta({ run, modelLabel = run.model }: { run: RunRecord; modelLabel?: string }) {
  const rows: [string, string][] = [
    ["Model", modelLabel === run.model ? `${run.model} · ${run.provider}` : modelLabel],
    ["Condition", run.skill ? `${conditionLabel(run.condition)} · skill ${run.skill.sha256.slice(0, 8)}` : conditionLabel(run.condition)],
    ["Reasoning", `${run.reasoning} → ${run.effort ?? "none sent (provider default)"}`],
    ["Repeat", `${run.repeat} · run ${run.order} in order`],
    ["Turns", `${run.turns.length}${run.status === "running" ? " so far" : ""}`],
    ["Served by", [...new Set(run.turns.map((t) => t.servedBy))].join(", ") || "–"],
    ["Harness", `${run.harness.commit?.slice(0, 7) ?? "no commit"}${run.harness.dirty ? " + uncommitted changes" : ""} · node ${run.harness.node}`],
  ];
  return (
    <div className="rmeta">
      <dl className="rmeta-list">
        {rows.map(([k, v]) => (
          <div key={k} className="rmeta-row">
            <dt className="cap">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {run.error && (
        <p className="rmeta-err" role="alert">
          Turn {run.error.turn} failed ({run.error.kind}{run.error.status ? ` ${run.error.status}` : ""}): {run.error.message}
        </p>
      )}
      <details className="rmeta-system">
        <summary>System prompt</summary>
        <pre className="mono">{run.system.text}</pre>
      </details>
    </div>
  );
}
