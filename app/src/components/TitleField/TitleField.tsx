import "./TitleField.css";

/** The experiment's name is the page title, editable in place. The placeholder stands in for a visible label. */
export function TitleField({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  return (
    <div className="tfield">
      <input id="exp-title" className="tfield-input" type="text" aria-label="Title" value={value} placeholder="Title" disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
