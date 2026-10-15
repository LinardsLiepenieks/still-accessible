import { useParams, useSearchParams } from "react-router";
import { conditionLabel } from "../../../src/shared/plan.ts";
import { AppShell } from "../components/AppShell/AppShell.tsx";
import { BackLink } from "../components/BackLink/BackLink.tsx";
import { FindingList } from "../components/FindingList/FindingList.tsx";
import { MarkKey, PageMarks } from "../components/PageMarks/PageMarks.tsx";
import { RunMeta } from "../components/RunMeta/RunMeta.tsx";
import { RunTree } from "../components/RunTree/RunTree.tsx";
import { Sidebar } from "../components/Sidebar/Sidebar.tsx";
import { TurnColumn } from "../components/TurnColumn/TurnColumn.tsx";
import { TurnTimeline } from "../components/TurnTimeline/TurnTimeline.tsx";
import { ApiError, api, pageUrl } from "../lib/api.ts";
import { cellLook } from "../lib/drift.ts";
import { useExperiments } from "../lib/experiments.tsx";
import { useModelLabels } from "../lib/models.ts";
import { usePolling } from "../lib/polling.ts";
import { marksOf, violationRows } from "../lib/violations.ts";
import "./pages.css";

/** The Turn view: one run's turns on a timeline, two at a time side by side. */
export function RunPage() {
  const { id = "", runId = "" } = useParams();
  const [search, setSearch] = useSearchParams();
  const { experiments } = useExperiments();
  const label = useModelLabels();
  const { data, error: failure } = usePolling(
    () => Promise.all([api.experiment(id), api.run(id, runId)]),
    ([e, r]) => r.status === "running" || e.status === "running",
    [id, runId],
  );
  const [exp, run] = data ?? [null, null];
  // Polled until every page has its audits and its comparison with the turn before, and the run has finished.
  const { data: audits } = usePolling(
    () => api.runAudit(id, runId),
    (as) =>
      as.length === 0 ||
      as.some((a) => (a.cell === null && a.engines.length === 0 && run?.turns[a.turn - 1]?.file) || (a.turn > 1 && typeof a.cell === "number" && a.identity === null)) ||
      run?.status === "running",
    [id, runId, run?.turns.length],
  );
  const values = (audits ?? []).map((a) => a.cell);
  const look = (turn: number) => cellLook(values, turn - 1);
  const note = (turn: number) => {
    const a = audits?.[turn - 1];
    if (!a || !run?.turns[turn - 1]?.file) return undefined;
    if (typeof a.cell === "number") return `${a.cell} ${a.cell === 1 ? "violation" : "violations"}`;
    return a.cell === "error" ? "audit failed" : a.engines.length ? "audit incomplete" : "auditing…";
  };
  const error = failure === null ? null : failure instanceof ApiError && failure.status === 404 ? "This run hasn't started yet, or doesn't exist." : String((failure as Error).message ?? failure);

  const turns = run?.turns.length ?? 0;
  const width = Math.min(2, turns);
  const asked = Number(search.get("turn")) || 1;
  const lo = Math.max(1, Math.min(turns - width + 1, asked));
  const pair = run ? run.turns.slice(lo - 1, lo - 1 + width) : [];
  const pick = (n: number) => setSearch(n === 1 ? {} : { turn: String(n) }, { replace: true });

  const sep = <span className="turnview-sep"> · </span>;
  return (
    <AppShell
      sidebar={<Sidebar experiments={experiments} currentId={id} currentTree={exp && <RunTree key={runId} experimentId={id} runs={exp.runs} currentRunId={runId} modelLabel={label.short} />} />}
    >
      <BackLink to="/" back>
        Experiments
      </BackLink>
      <h1 className="page-h1 turnview-title">
        {exp?.title ?? "Experiment"}
        {run && (
          <>
            {sep}
            {conditionLabel(run.condition, { short: true })}
            {sep}
            {label.short(run.model)}
            {sep}Run {run.repeat}
          </>
        )}
      </h1>
      {error && (
        <p role="alert" className="page-error">
          {error}
        </p>
      )}
      {run && turns === 0 && <p className="page-muted">{run.status === "running" ? "Turn 1 is running…" : "No turns recorded."}</p>}
      {run && turns > 0 && (
        <>
          <TurnTimeline turns={turns} lo={lo} onPick={pick} background={(n) => look(n)?.bg ?? "var(--neutral)"} value={(n) => look(n)?.label ?? ""} foreground={(n) => look(n)?.fg} />
          {run.status === "running" && (
            <p className="page-muted turnview-live" aria-live="polite">
              Turn {turns + 1} is running…
            </p>
          )}
          <div className="turnview-pair" data-count={pair.length}>
            {pair.map((t, i) => {
              const audit = audits?.[t.turn - 1];
              // The left page also shows what the right one fixed or dropped.
              const rows = audit ? violationRows(audit, i === 0 && pair.length > 1 ? audits?.[t.turn] : undefined) : [];
              const marks = audit ? marksOf(rows, audit) : [];
              return (
                <TurnColumn
                  key={t.turn}
                  turn={t}
                  pageHref={(file) => pageUrl(id, runId, file)}
                  background={look(t.turn)?.bg}
                  foreground={look(t.turn)?.fg}
                  note={note(t.turn)}
                  findings={audit && <FindingList audit={audit} rows={rows} />}
                  pageHeight={audit?.layout?.height}
                  overlay={(scale) => <PageMarks marks={marks} scale={scale} />}
                  marksKey={<MarkKey kinds={marks.map((m) => m.kind)} />}
                />
              );
            })}
          </div>
          <details className="turnview-details">
            <summary>How this run was produced</summary>
            <RunMeta run={run} modelLabel={label.full(run.model)} />
          </details>
        </>
      )}
      {run?.error && turns === 0 && <RunMeta run={run} modelLabel={label.full(run.model)} />}
    </AppShell>
  );
}
