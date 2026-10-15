import { Link } from "react-router";
import type { RunSummary } from "../../../../src/shared/types.ts";
import { cellLook, netOf, sign, turnValues } from "../../lib/drift.ts";
import "./TurnCells.css";

/** Where a turn stands: generated (audited or not), still to come, failed, or past the run's end. */
type State = "made" | "waiting" | "failed" | "none";

function stateOf(r: RunSummary, turn: number): State {
  if (turn > r.turnsTotal) return "none";
  if (turn <= r.turnsDone) return "made";
  if (r.status === "pending" || r.status === "running") return "waiting";
  if (r.status === "failed" && turn === r.turnsDone + 1) return "failed";
  return "none";
}

/** A group's state: made once any of its runs made that turn. */
function groupStateOf(runs: RunSummary[], turn: number): State {
  const states = runs.map((r) => stateOf(r, turn));
  return states.includes("made") ? "made" : states.includes("waiting") ? "waiting" : "none";
}

interface Props {
  /** One run, or every run in a group. */
  runs: RunSummary[];
  columns: number;
  /** For a single run: where its turn N opens. Made turns become links. */
  turnHref?: (turn: number) => string;
  /** The run's name for screen readers, "Run 2". */
  runLabel?: string;
}

/**
 * One row of turn cells, placed into the parent's grid. An audited turn shows
 * its count at turn 1, then the change from the turn before, coloured by drift
 * since turn 1 (a group shows the median of its finished runs). A turn not
 * audited yet is a grey patch reading NA; "!" means its audit failed; a turn
 * still to come is dashed; a failed turn is a red dashed ×; blank past the end.
 */
export function TurnCells({ runs, columns, turnHref, runLabel = "Run" }: Props) {
  const values = turnValues(runs, columns);
  return (
    <>
      {Array.from({ length: columns }, (_, i) => i + 1).map((t) => {
        const state = runs.length === 1 ? stateOf(runs[0], t) : groupStateOf(runs, t);
        const look = state === "made" ? cellLook(values, t - 1) : null;
        const error = state === "made" && values[t - 1] === "error";
        const label = look?.label ?? (error ? "!" : state === "made" ? "NA" : state === "failed" ? "×" : "");
        const className = `tcell tcell-${state}${look ? " tcell-audited" : ""}${error ? " tcell-error" : ""}`;
        const style = look ? { background: look.bg, color: look.fg } : undefined;
        const v = values[t - 1];
        const sr = typeof v === "number" ? `${v} violations` : error ? "audit failed" : "not audited";
        return turnHref && state === "made" ? (
          <Link key={t} to={turnHref(t)} className={className} style={style} aria-label={`${runLabel}, turn ${t}, ${sr}`}>
            <span aria-hidden="true">{label}</span>
          </Link>
        ) : (
          <span key={t} className={className} style={style} aria-hidden="true">
            {label}
          </span>
        );
      })}
    </>
  );
}

/** The Net column: change from the first audited turn to the last, red for more violations, green for fewer. */
export function TurnNet({ runs, columns }: { runs: RunSummary[]; columns: number }) {
  const net = netOf(turnValues(runs, columns));
  if (net === null) return <span />;
  return (
    <span className="tnet mono" data-dir={net > 0 ? "worse" : net < 0 ? "better" : "same"}>
      {sign(net)}
    </span>
  );
}
