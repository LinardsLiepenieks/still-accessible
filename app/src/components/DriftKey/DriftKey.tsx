import { stepBg } from "../../lib/drift.ts";
import "./DriftKey.css";

/** "Fewer ■■■■■■■■■ More violations": the colour key, read left to right. */
export function DriftKey() {
  return (
    <div className="dkey cap">
      <span className="sr">Cell colour shows drift since turn 1; the number is the change from the turn before.</span>
      <span style={{ color: "var(--better)" }}>Fewer</span>
      <span className="dkey-swatches" aria-hidden="true">
        {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => (
          <span key={k} style={{ background: stepBg(k) }} />
        ))}
      </span>
      <span style={{ color: "var(--worse)" }}>More violations</span>
    </div>
  );
}
