import { conditionLabel } from "../../../../src/shared/plan.ts";
import type { RunRecord } from "../../../../src/shared/types.ts";
import "./RunMeta.css";

/** How the run was produced: the facts its run.json records, as a list. */
export function RunMeta({ run, modelLabel = run.model }: { run: RunRecord; modelLabel?: string }) {
  const rows: [string, string][] = [
    ["Model", `${modelLabel === run.model ? run.model : modelLabel} · ${run.agent} given ${run.sentModel}`],
    ["Condition", run.skill ? `${conditionLabel(run.condition)} · skill ${run.skill.sha256.slice(0, 8)}` : conditionLabel(run.condition)],
    ["Agent", `${String(run.agentInit?.version ?? run.harness.cli[run.agent === "codex" ? "codex" : "claude"] ?? "version unknown")} · default settings`],
    ["Repeat", `${run.repeat} · run ${run.order} in order`],
    ["Turns", `${run.turns.length}${run.status === "running" ? " so far" : ""}`],
    ["Served by", [...new Set(run.turns.map((t) => t.servedBy))].join(", ") || "–"],
    ["Workspace", run.workspace],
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
        <summary>Output rule (added to turn 1)</summary>
        <pre className="mono">{run.outputRule.text}</pre>
      </details>
      {run.agentInit && (
        <details className="rmeta-system">
          <summary>What the agent loaded</summary>
          <pre className="mono">{JSON.stringify(run.agentInit, null, 2)}</pre>
        </details>
      )}
    </div>
  );
}
