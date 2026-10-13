import { A11Y_WORDS } from "../../../../src/shared/plan.ts";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./FollowupList.css";

/**
 * Scripted follow-ups, identical for every run. Turn 1 is the brief, so they
 * start at turn 2. One empty field always waits at the end.
 */
export function FollowupList({ followups, onChange }: { followups: string[]; onChange: (f: string[]) => void }) {
  const filled = [...followups];
  while (filled.length && !filled[filled.length - 1].trim()) filled.pop();
  const shown = [...filled, ""];

  function set(i: number, v: string) {
    const next = [...shown];
    next[i] = v;
    while (next.length && !next[next.length - 1].trim()) next.pop();
    onChange(next);
  }

  return (
    <FormSection id="s-followups" title="Follow-ups">
      <div className="fu">
        {shown.map((f, i) => {
          const flagged = A11Y_WORDS.test(f);
          const id = `fu-${i}`;
          return (
            <div key={i} className="fu-row">
              <label htmlFor={id} className="fu-l">Turn {i + 2}</label>
              <div className={`fu-box${flagged ? " fu-flag" : ""}`}>
                <textarea
                  id={id}
                  className="fu-ta"
                  rows={1}
                  value={f}
                  aria-invalid={flagged || undefined}
                  placeholder={i === filled.length ? "Next change to ask for" : undefined}
                  onChange={(e) => set(i, e.target.value)}
                />
              </div>
              {flagged && <span className="fu-warn">Mentions accessibility. A follow-up that does contaminates the run.</span>}
            </div>
          );
        })}
      </div>
    </FormSection>
  );
}
