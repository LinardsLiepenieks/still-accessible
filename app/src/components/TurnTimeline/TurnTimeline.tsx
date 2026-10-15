import "./TurnTimeline.css";

interface Props {
  /** Turns that exist so far. */
  turns: number;
  /** First turn of the two-turn window. */
  lo: number;
  onPick: (lo: number) => void;
  /** Per-turn colour, once the audit gives one; neutral until then. */
  background?: (turn: number) => string;
  /** Per-turn label after "T3", e.g. "(+1)"; empty until the audit. */
  value?: (turn: number) => string;
  /** Per-turn text colour; the darkest drift colours take white. */
  foreground?: (turn: number) => string | undefined;
}

/**
 * The run's turns, edge to edge, with a two-turn window like a brush. Clicking
 * a turn outside the window slides the window there; the arrows step it.
 */
export function TurnTimeline({ turns, lo, onPick, background = () => "var(--neutral)", value = () => "", foreground = () => undefined }: Props) {
  const width = Math.min(2, turns);
  const hi = lo + width - 1;
  const clamp = (n: number) => Math.max(1, Math.min(turns - width + 1, n));
  const pick = (n: number) => onPick(n < lo ? clamp(n) : n > hi ? clamp(n - width + 1) : lo);
  return (
    <div className="ttl" style={{ gridTemplateColumns: `28px 8px repeat(${turns}, minmax(44px, 1fr)) 8px 28px` }} role="group" aria-label="Turns">
      <button type="button" className="ttl-step" style={{ gridColumn: 1 }} aria-label="Previous turns" disabled={lo <= 1} onClick={() => onPick(clamp(lo - 1))}>
        ←
      </button>
      {Array.from({ length: turns }, (_, i) => i + 1).map((n) => {
        const on = n >= lo && n <= hi;
        const v = value(n);
        return (
          <button
            key={n}
            type="button"
            className={`ttl-cell${n === 1 ? " ttl-first" : ""}`}
            style={{ gridColumn: n + 2, background: background(n), color: foreground(n) }}
            aria-current={on ? "true" : "false"}
            aria-label={`Turn ${n}${v ? `: ${v}` : ""}`}
            onClick={() => pick(n)}
          >
            <b>T{n}</b>
            {v && <span className="ttl-v">({v})</span>}
          </button>
        );
      })}
      <span className="ttl-brush" style={{ gridColumn: `${lo + 2} / ${hi + 3}` }} data-pair={width === 2 || undefined} aria-hidden="true" />
      <button type="button" className="ttl-step" style={{ gridColumn: turns + 4 }} aria-label="Next turns" disabled={hi >= turns} onClick={() => onPick(clamp(lo + 1))}>
        →
      </button>
    </div>
  );
}
