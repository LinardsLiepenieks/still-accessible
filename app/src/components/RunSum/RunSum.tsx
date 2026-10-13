import type { PlanCounts, Problem } from "../../../../src/shared/types.ts";
import { Button } from "../Button/Button.tsx";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./RunSum.css";

interface Props {
  counts: PlanCounts;
  withAndWithoutTools: boolean;
  repeats: string;
  parallel: string;
  onTools: (both: boolean) => void;
  onRepeats: (v: string) => void;
  onParallel: (v: string) => void;
  /** Checks that keep Run disabled. Save draft ignores them. */
  problems: Problem[];
  busy?: boolean;
  /** "Saved", or an error. */
  note?: { text: string; error?: boolean } | null;
  queued?: boolean;
  onSave: () => void;
  onRun: () => void;
  onDelete?: () => void;
}

const plural = (n: number, one: string) => (n === 1 ? one : one + "s");

/** "Save and run": the run count as a stacked sum, then the buttons. */
export function RunSum(p: Props) {
  const c = p.counts;
  return (
    <FormSection id="s-run" title="Save and run">
      <div className="rsum">
        <div className="rsum-calc" aria-live="polite">
          <span className="rsum-n">{c.models}</span>
          <span>{plural(c.models, "model")}<span className="rsum-op">×</span></span>
          <span className="rsum-n">{c.conditions}</span>
          <span>{plural(c.conditions, "condition")}<span className="rsum-op">×</span></span>
          <span className="rsum-dd">
            <span className="rsum-ddbox">
              <span className="rsum-n">{c.tools}</span>
              <span>{c.tools === 2 ? "(with and without audit tools)" : "(without audit tools)"}</span>
              <select aria-label="Audit tools" value={p.withAndWithoutTools ? "both" : "off"} onChange={(e) => p.onTools(e.target.value === "both")}>
                <option value="both">2 – with and without audit tools</option>
                <option value="off">1 – without audit tools</option>
              </select>
            </span>
            <span>×</span>
          </span>
          <span className="rsum-n">
            <input className="rsum-in" type="text" inputMode="numeric" aria-label="Repeats" value={p.repeats} onChange={(e) => p.onRepeats(e.target.value)} />
          </span>
          <span>{plural(c.repeats, "repeat")}<span className="rsum-op">=</span></span>
          <span className="rsum-n rsum-tot">{c.runs}</span>
          <span className="rsum-tot rsum-totl">
            {plural(c.runs, "run")},
            <span className="rsum-par">
              <input className="rsum-in rsum-sm" type="text" inputMode="numeric" aria-label="Parallel runs" value={p.parallel} onChange={(e) => p.onParallel(e.target.value)} /> at a time
            </span>
          </span>
        </div>

        {p.queued ? (
          <p className="rsum-queued">Queued. The setup is frozen; runs will use exactly this.</p>
        ) : (
          <>
            <div className="rsum-btns">
              <Button variant="text" disabled={p.busy} onClick={p.onSave}>Save draft</Button>
              <Button variant="solid" disabled={p.busy || p.problems.length > 0} onClick={p.onRun}>Run experiment</Button>
              {p.onDelete && <Button variant="text" disabled={p.busy} onClick={p.onDelete}>Delete draft</Button>}
            </div>
            {p.problems.length > 0 && (
              <ul className="rsum-problems" aria-label="Before it can run">
                {p.problems.map((x, i) => <li key={i}>{x.message}</li>)}
              </ul>
            )}
          </>
        )}
        {p.note && <p className={`rsum-note${p.note.error ? " rsum-err" : ""}`} role="status">{p.note.text}</p>}
      </div>
    </FormSection>
  );
}
