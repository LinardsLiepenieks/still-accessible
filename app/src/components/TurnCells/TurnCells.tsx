import { Link } from "react-router";
import type { RunSummary } from "../../../../src/shared/types.ts";
import "./TurnCells.css";

/** What a turn cell shows until the audit gives it a colour and a number. */
type Cell = "made" | "waiting" | "failed" | "none";

function cellOf(r: RunSummary, turn: number): Cell {
  if (turn > r.turnsTotal) return "none";
  if (turn <= r.turnsDone) return "made";
  if (r.status === "pending" || r.status === "running") return "waiting";
  if (r.status === "failed" && turn === r.turnsDone + 1) return "failed";
  return "none";
}

/** A group's cell: made once any of its runs made that turn. */
function groupCellOf(runs: RunSummary[], turn: number): Cell {
  const cells = runs.map((r) => cellOf(r, turn));
  return cells.includes("made") ? "made" : cells.includes("waiting") ? "waiting" : "none";
}

const LABEL: Record<Cell, string> = { made: "NA", waiting: "", failed: "×", none: "" };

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
 * One row of turn cells, placed into the parent's grid. A made turn is a grey
 * patch reading NA until the audit gives it a number; a turn still to come is
 * dashed; a failed turn is a red dashed ×; blank past the run's end.
 */
export function TurnCells({ runs, columns, turnHref, runLabel = "Run" }: Props) {
  return (
    <>
      {Array.from({ length: columns }, (_, i) => i + 1).map((t) => {
        const cell = runs.length === 1 ? cellOf(runs[0], t) : groupCellOf(runs, t);
        const className = `tcell tcell-${cell}`;
        return turnHref && cell === "made" ? (
          <Link key={t} to={turnHref(t)} className={className} aria-label={`${runLabel}, turn ${t}, not audited`}>
            <span aria-hidden="true">{LABEL[cell]}</span>
          </Link>
        ) : (
          <span key={t} className={className} aria-hidden="true">
            {LABEL[cell]}
          </span>
        );
      })}
    </>
  );
}
