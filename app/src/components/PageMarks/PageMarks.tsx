import { useEffect, useState } from "react";
import type { MarkKind } from "../../lib/violations.ts";
import "./PageMarks.css";

export interface Mark {
  n: number;
  kind: MarkKind;
  /** In page pixels at the page's own width. */
  box: { x: number; y: number; w: number; h: number };
  /** "1.4.3 · new, on a new element" */
  title: string;
  /** What's wrong, the element, who found it. */
  lines: string[];
  /** Where the full row is, e.g. "#v-3-2". */
  href: string;
}

/** How far a pin hangs out from its mark's corner, in screen pixels (half its 18px size). */
const PIN_OFFSET = -9;

export const MARK_NAMES: Record<MarkKind, string> = {
  new: "new",
  regression: "new on an existing element",
  carried: "carried",
  "fixed-next": "fixed in the next turn",
  "removed-next": "gone with its element next turn",
  plain: "violation",
};

/**
 * Numbered squares over the page, one per violation, styled by what happened
 * to it. Hover or focus shows what it is; a click goes to its row in the list.
 * Sits inside a scaled page frame: boxes are in page pixels, `scale` maps them
 * to the screen.
 */
export function PageMarks({ marks, scale }: { marks: Mark[]; scale: number }) {
  const [tip, setTip] = useState<{ mark: Mark; left: number; top: number; below: boolean } | null>(null);
  // The tip is placed on screen, so any scroll (the frame's or the page's) leaves it behind: hide it.
  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    document.addEventListener("scroll", hide, { capture: true, once: true });
    return () => document.removeEventListener("scroll", hide, { capture: true });
  }, [tip]);
  const show = (mark: Mark) => (e: { currentTarget: HTMLElement }) => {
    const r = e.currentTarget.getBoundingClientRect();
    const below = r.top < window.innerHeight / 2;
    setTip({ mark, left: Math.min(Math.max(8, r.left), window.innerWidth - 328), top: below ? r.bottom + 6 : r.top - 6, below });
  };
  return (
    <div className="pmarks">
      {marks.map((m) => (
        <a
          key={m.n}
          className="pmarks-mark"
          data-kind={m.kind}
          href={m.href}
          aria-label={`Violation ${m.n}: ${m.title}`}
          style={{ left: m.box.x * scale, top: m.box.y * scale, width: Math.max(6, m.box.w * scale), height: Math.max(6, m.box.h * scale) }}
          onMouseEnter={show(m)}
          onFocus={show(m)}
          onMouseLeave={() => setTip(null)}
          onBlur={() => setTip(null)}
        >
          {/* The pin hangs off the top-left corner, except where that would leave the frame: at the page's top or left edge it tucks inside. */}
          <span className="pmarks-pin" aria-hidden="true" style={{ left: Math.max(PIN_OFFSET, -m.box.x * scale), top: Math.max(PIN_OFFSET, -m.box.y * scale) }}>
            {m.n}
          </span>
        </a>
      ))}
      {tip && (
        <div className="pmarks-tip" role="tooltip" data-below={tip.below} style={{ left: tip.left, top: tip.top }}>
          <b>
            <span className="pmarks-tipn" data-kind={tip.mark.kind}>
              {tip.mark.n}
            </span>{" "}
            {tip.mark.title}
          </b>
          {tip.mark.lines.map((l, i) => (
            <span key={i} className={i === 0 ? "pmarks-msg" : "pmarks-sub mono"}>
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** The key under the page: only the kinds that appear. */
export function MarkKey({ kinds }: { kinds: MarkKind[] }) {
  const shown = (Object.keys(MARK_NAMES) as MarkKind[]).filter((k) => kinds.includes(k));
  if (shown.length === 0) return null;
  return (
    <ul className="pmarks-key" aria-label="Marks on the page">
      {shown.map((k) => (
        <li key={k}>
          <span className="pmarks-swatch" data-kind={k} aria-hidden="true" />
          {MARK_NAMES[k]}
        </li>
      ))}
    </ul>
  );
}
