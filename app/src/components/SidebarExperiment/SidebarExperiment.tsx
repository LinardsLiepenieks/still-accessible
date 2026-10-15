import { Link } from "react-router";
import { ExperimentGlyph } from "../ExperimentGlyph/ExperimentGlyph.tsx";
import "./SidebarExperiment.css";

interface Props {
  name: string;
  status: string;
  medians: (number | null)[];
  to: string;
  running?: boolean;
  /** Finished and not opened yet. */
  fresh?: boolean;
  current?: boolean;
}

/** One experiment in the sidebar: ring glyph, name, run status. */
export function SidebarExperiment({ name, status, medians, to, running, fresh, current }: Props) {
  return (
    <div className="sbexp">
      <ExperimentGlyph medians={medians} />
      <span className="sbexp-text">
        <Link className="sbexp-name" to={to} title={name || "Untitled"} aria-current={current ? "page" : undefined}>
          {name || "Untitled"}
        </Link>
        <span className="sbexp-status">
          {running && <span className="sbexp-live" aria-hidden="true" />}
          {fresh && (
            <span className="sbexp-fresh">
              <span aria-hidden="true" />
              Done
            </span>
          )}
          <span>{status}</span>
        </span>
      </span>
    </div>
  );
}
