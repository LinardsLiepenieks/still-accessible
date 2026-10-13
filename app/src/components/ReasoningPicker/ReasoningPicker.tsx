import type { Reasoning } from "../../../../src/shared/types.ts";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./ReasoningPicker.css";

const OPTIONS: { value: Reasoning; label: string }[] = [
  { value: "lowest", label: "Lowest" },
  { value: "default", label: "Default" },
  { value: "highest", label: "Highest" },
];

/** Each model runs at this position on its own effort scale. */
export function ReasoningPicker({ value, onChange }: { value: Reasoning; onChange: (v: Reasoning) => void }) {
  return (
    <FormSection id="s-reasoning" title="Relative reasoning">
      <div className="rseg" role="radiogroup" aria-labelledby="s-reasoning">
        {OPTIONS.map((o) => (
          <label key={o.value} className="rseg-o">
            <input type="radio" name="reasoning" className="sr" checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </FormSection>
  );
}
