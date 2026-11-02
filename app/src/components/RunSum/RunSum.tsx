import { FEEDBACK_LABEL, plural } from "../../../../src/shared/plan.ts";
import type { Feedback, PlanCounts, Problem } from "../../../../src/shared/types.ts";
import { Button } from "../Button/Button.tsx";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./RunSum.css";

interface Props {
  counts: PlanCounts;
  feedback: Feedback;
  repeats: string;
  parallel: string;
  onFeedback: (f: Feedback) => void;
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
          <span className="rsum-dd">
            <span className="rsum-ddbox rsum-fb">
              <span>each with {FEEDBACK_LABEL[c.feedback]}</span>
              <select aria-label="Feedback after each turn" value={p.feedback} onChange={(e) => p.onFeedback(e.target.value as Feedback)}>
                {(Object.keys(FEEDBACK_LABEL) as Feedback[]).map((f) => <option key={f} value={f}>{FEEDBACK_LABEL[f]}</option>)}
              </select>
            </span>
          </span>
        </div>

        {p.queued ? (
          <p className="rsum-queued">
            The setup is frozen; its runs use exactly this.
          </p>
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
