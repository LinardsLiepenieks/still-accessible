import type { ReactNode } from "react";
import type { EngineId } from "../../../../src/shared/types.ts";
import { FormSection } from "../FormSection/FormSection.tsx";
import "./AuditEngines.css";

const ENGINES: { id: EngineId; name: string; hint: string; icon: ReactNode }[] = [
  {
    id: "axe",
    name: "axe-core",
    hint: "Structural rules · target-size (2.5.8) switched on",
    icon: <><rect x="3" y="3" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M7 11l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.8" /></>,
  },
  {
    id: "htmlcs",
    name: "HTML_CodeSniffer",
    hint: "Independent implementation of the WCAG techniques · WCAG2AA",
    icon: <path d="M8 5l-5 6 5 6M14 5l5 6-5 6" fill="none" stroke="currentColor" strokeWidth="1.8" />,
  },
  {
    id: "ibm",
    name: "IBM Equal Access",
    hint: "Third independent rule set",
    icon: <><circle cx="11" cy="11" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M3 11h16M11 3c3 3 3 13 0 16M11 3c-3 3-3 13 0 16" fill="none" stroke="currentColor" strokeWidth="1.2" /></>,
  },
  {
    id: "semantic",
    name: "Semantic checks",
    hint: "Rule-based · 1.4.10 reflow at 320px · next: 1.1.1 alt text · 1.3.1 placeholder-as-label · 2.4.4 link text · 4.1.2 names",
    icon: <text x="11" y="15.5" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="12" fontWeight="700" fill="currentColor">Aa</text>,
  },
];

/** The audit engines. Selected ones measure every run; they also become the agent's tools in the "with audit tools" runs. */
export function AuditEngines({ engines, onChange }: { engines: EngineId[]; onChange: (e: EngineId[]) => void }) {
  return (
    <FormSection id="s-audit" title="Audit">
      <ul className="aud">
        {ENGINES.map((e) => {
          const on = engines.includes(e.id);
          return (
            <li key={e.id} className="aud-card" data-off={!on || undefined}>
              <button
                type="button"
                className="aud-btn"
                aria-label={on ? `Remove ${e.name}` : `Add ${e.name}`}
                onClick={() => onChange(on ? engines.filter((x) => x !== e.id) : ENGINES.map((x) => x.id).filter((x) => x === e.id || engines.includes(x)))}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d={on ? "M2 6h8" : "M2 6h8M6 2v8"} /></svg>
              </button>
              <span className="aud-ico" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 22 22">{e.icon}</svg></span>
              <span className="aud-txt">
                <strong>{e.name}</strong>
                <span>{e.hint}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </FormSection>
  );
}
