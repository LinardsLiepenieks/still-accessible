import { Link } from "react-router";
import type { AgentInfo } from "../../../../src/shared/types.ts";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./ModelPicker.css";

interface Props {
  agents: AgentInfo[];
  selected: string[];
  onChange: (ids: string[]) => void;
}

/** One line per model whose agent is signed in: check · name · agent · CLI version. */
export function ModelPicker({ agents, selected, onChange }: Props) {
  const rows = agents.filter((a) => a.signedIn).flatMap((a) => a.models.map((m) => ({ ...m, agent: a.label, version: a.version })));
  // A model picked earlier whose agent has since signed out stays visible, so it can be unticked.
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
              <span className="mpick-meta"> · {m.agent}</span>
            </span>
            <span className="mpick-key mono">{m.version}</span>
          </label>
        ))}
        {orphans.map((id) => (
          <label key={id} className="mpick-row">
            <input type="checkbox" className="mpick-check" checked onChange={() => toggle(id)} />
            <span className="mpick-name"><strong>{id}</strong></span>
            <span className="mpick-key mpick-warn">agent not signed in</span>
          </label>
        ))}
        {rows.length === 0 && (
          <p className="mpick-empty">
            No agent is signed in. See <Link to="/agents">Agents</Link>.
          </p>
        )}
      </fieldset>
    </FormSection>
  );
}
