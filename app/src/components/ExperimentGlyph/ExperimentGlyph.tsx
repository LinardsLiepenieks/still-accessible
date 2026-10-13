import { driftStep, stepBg } from "../../lib/drift.ts";
import "./ExperimentGlyph.css";

const TURNS = 9;

/** Nine nested rings, outermost = turn 1, coloured by drift since turn 1. Dashed = no data yet. */
export function ExperimentGlyph({ medians, size = 48 }: { medians: (number | null)[]; size?: number }) {
  const first = medians[0];
  return (
    <span className="glyph" aria-hidden="true" style={{ width: size, height: size }}>
      {Array.from({ length: TURNS }, (_, t) => {
        const v = medians[t];
        const has = v != null && first != null;
        return (
          <span
            key={t}
            className="glyph-ring"
            style={{
              inset: `${t * 5}%`,
              borderWidth: size / 20,
              borderColor: has ? stepBg(driftStep(v - first)) : "transparent",
              outlineStyle: has ? "solid" : "dashed",
            }}
          />
        );
      })}
    </span>
  );
}
