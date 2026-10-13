import { Link } from "react-router";
import type { ProviderInfo } from "../../../../src/shared/types.ts";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./ModelPicker.css";

interface Props {
  providers: ProviderInfo[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

/** One line per model whose provider has an API key: check · name · provider · key. */
export function ModelPicker({ providers, selected, onChange }: Props) {
  const rows = providers.filter((p) => p.keySet).flatMap((p) => p.models.map((m) => ({ ...m, provider: p.label, keyHint: p.keyHint })));
  // A model picked earlier whose key has since been removed stays visible, so it can be unticked.
  const orphans = selected.filter((id) => !rows.some((r) => r.id === id));
  const all = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  const extras = rows.length
    ? [
        <span key="n" className="fsec-count">{selected.length} of {rows.length}</span>,
        <button key="a" type="button" className="fsec-action" onClick={() => onChange(all ? [] : rows.map((r) => r.id))}>
          {all ? "Select none" : "Select all"}
        </button>,
      ]
    : [];

  return (
    <FormSection id="s-models" title="Models" extras={extras}>
      <fieldset className="mpick" aria-labelledby="s-models">
        {rows.map((m) => (
          <label key={m.id} className="mpick-row">
            <input type="checkbox" className="mpick-check" checked={selected.includes(m.id)} onChange={() => toggle(m.id)} />
            <span className="mpick-name">
              <strong>{m.label}</strong>
              <span className="mpick-meta"> · {m.provider}</span>
            </span>
            <span className="mpick-key mono">{m.keyHint}</span>
          </label>
        ))}
        {orphans.map((id) => (
          <label key={id} className="mpick-row">
            <input type="checkbox" className="mpick-check" checked onChange={() => toggle(id)} />
            <span className="mpick-name"><strong>{id}</strong></span>
            <span className="mpick-key mpick-warn">no API key</span>
          </label>
        ))}
        {rows.length === 0 && (
          <p className="mpick-empty">
            No API keys yet. Add one in <Link to="/models">Models and API keys</Link>.
          </p>
        )}
      </fieldset>
    </FormSection>
  );
}
