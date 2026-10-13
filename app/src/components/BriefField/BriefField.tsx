import { A11Y_WORDS } from "../../../../src/shared/plan.ts";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./BriefField.css";

export interface Brief {
  text: string;
  sourceName: string | null;
}

const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** The brief: typed in, or uploaded from a .md file (its text is copied in). */
export function BriefField({ value, onChange }: { value: Brief; onChange: (b: Brief) => void }) {
  const flagged = A11Y_WORDS.test(value.text);
  async function upload(file: File | undefined) {
    if (file) onChange({ text: await file.text(), sourceName: file.name });
  }
  const extra = value.sourceName ? (
    <span className="brief-file">
      <span>{value.sourceName}</span>
      <button type="button" className="brief-x" aria-label={`Remove ${value.sourceName}`} onClick={() => onChange({ text: "", sourceName: null })}>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" /></svg>
      </button>
    </span>
  ) : (
    <label className="brief-up">
      <input className="sr" type="file" accept=".md,.txt,text/markdown,text/plain" onChange={(e) => (upload(e.target.files?.[0]), (e.target.value = ""))} />
      Upload file
    </label>
  );

  return (
    <FormSection id="s-brief" title={<label htmlFor="brief">Brief</label>} extras={[extra]}>
      <div className="brief-wrap">
        <div className={`brief-box${flagged ? " brief-flag" : ""}`}>
          <textarea
            id="brief"
            className="brief-ta"
            rows={3}
            value={value.text}
            aria-invalid={flagged || undefined}
            aria-describedby="brief-meta"
            placeholder="Describe the page: what it is for and what it needs."
            onChange={(e) => onChange({ ...value, text: e.target.value })}
          />
        </div>
        <span id="brief-meta" className="brief-cnt">{words(value.text)} words</span>
      </div>
      {flagged && <span className="brief-warn">The brief mentions accessibility, so the baseline would not be a baseline.</span>}
    </FormSection>
  );
}
