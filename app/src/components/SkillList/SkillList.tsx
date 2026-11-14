import { useState } from "react";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./SkillList.css";

export interface Skill {
  name: string;
  text: string;
}

const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** Skills are any .md files. Adding one copies its text into the experiment. */
export function SkillList({
  skills,
  onChange,
  baseline = true,
  onBaseline,
}: {
  skills: Skill[];
  onChange: (s: Skill[]) => void;
  /** Whether a no-skill baseline condition runs alongside the skills. */
  baseline?: boolean;
  onBaseline?: (on: boolean) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState<Skill | null>(null);

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const added = await Promise.all([...files].map(async (f) => ({ name: f.name.replace(/\.md$/i, ""), text: await f.text() })));
    onChange([...skills, ...added]);
    setMenu(false);
  }

  return (
    <FormSection id="s-skills" title="Skills">
      <div className="skl">
        {onBaseline && (
          <label className="skl-baseline">
            <input type="checkbox" checked={baseline} onChange={(e) => onBaseline(e.target.checked)} />
            Also run a baseline with no skill
          </label>
        )}
        {skills.length > 0 && (
          <ul className="skl-list">
            {skills.map((s, i) => (
              <li key={i} className="skl-item">
                <button type="button" className="skl-x" aria-label={`Remove ${s.name}`} onClick={() => onChange(skills.filter((_, j) => j !== i))}>
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8" /></svg>
                </button>
                <strong>{s.name}</strong>
                <span className="skl-meta mono">{words(s.text)} words</span>
              </li>
            ))}
          </ul>
        )}

        {draft && (
          <div className="skl-editor">
            <label className="skl-field">
              <span>Name</span>
              <input type="text" value={draft.name} placeholder="minimalism-rules" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <label className="skl-field">
              <span>Text</span>
              <textarea className="mono" rows={6} value={draft.text} placeholder="Text sent before the brief in turn 1 when this condition runs." onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
            </label>
            <div className="skl-actions">
              <button type="button" className="skl-btn skl-btn-solid" disabled={!draft.name.trim() || !draft.text.trim()} onClick={() => (onChange([...skills, { name: draft.name.trim(), text: draft.text }]), setDraft(null))}>
                Add skill
              </button>
              <button type="button" className="skl-btn" onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </div>
        )}

        <div className="skl-add-wrap">
          <button type="button" className="skl-add" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="2" /></svg>
            Add skill
          </button>
          {menu && (
            <div className="skl-menu" role="group" aria-label="Add a skill">
              <button type="button" onClick={() => (setDraft({ name: "", text: "" }), setMenu(false))}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14l1-4 8-8 3 3-8 8z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
                Write skill
              </button>
              <label>
                <input className="sr" type="file" accept=".md,text/markdown" multiple onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))} />
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11V2M4.5 5.5L8 2l3.5 3.5M2 11v3h12v-3" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
                Add from file
                <span className="skl-hint mono">.md</span>
              </label>
            </div>
          )}
        </div>
      </div>
    </FormSection>
  );
}
