// 1.4.10 Reflow, a harness check: at 320 CSS px wide, content must not need
// scrolling sideways. Geometric, so only a rendered page can answer it. When
// the page does scroll sideways, each element that sticks out past the edge
// is a finding, reported at the outermost such element; elements inside a
// container that scrolls or clips on its own don't make the page scroll.

import type { Finding } from "../../shared/types.ts";
import type { Rendered } from "./render.ts";

export const REFLOW_VIEWPORT = { width: 320, height: 256 };

interface Offender {
  selector: string;
  html: string;
  right: number;
}

export async function reflowFindings({ page }: Rendered): Promise<Finding[]> {
  const result = await page.evaluate((): { scrollWidth: number; width: number; offenders: Offender[] } => {
    const width = document.documentElement.clientWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    if (scrollWidth <= width + 1) return { scrollWidth, width, offenders: [] };

    const selectorOf = (el: Element): string => {
      if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) return `#${CSS.escape(el.id)}`;
      const parent = el.parentElement;
      const tag = el.tagName.toLowerCase();
      if (!parent || tag === "html" || tag === "body") return tag;
      const same = [...parent.children].filter((c) => c.tagName === el.tagName);
      const nth = same.length > 1 ? `:nth-of-type(${same.indexOf(el) + 1})` : "";
      return `${selectorOf(parent)} > ${tag}${nth}`;
    };
    const sticksOut = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.right > width + 1;
    };
    const clipped = (el: Element) => {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        if (getComputedStyle(a).overflowX !== "visible") return true;
      }
      return false;
    };

    const offenders: Offender[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (!sticksOut(el) || clipped(el)) continue;
      // Report the outermost: skip elements whose parent already sticks out.
      if (el.parentElement && el.parentElement !== document.body && sticksOut(el.parentElement)) continue;
      offenders.push({ selector: selectorOf(el), html: el.outerHTML.slice(0, 300), right: Math.round(el.getBoundingClientRect().right) });
    }
    if (offenders.length === 0) offenders.push({ selector: "body", html: "<body>", right: scrollWidth });
    return { scrollWidth, width, offenders };
  });

  return result.offenders.map((o) => ({
    engine: "semantic",
    rule: "reflow-320",
    criterion: "1.4.10",
    kind: "violation",
    element: o.selector,
    html: o.html,
    message: `At ${result.width}px wide the page scrolls sideways to ${result.scrollWidth}px; this element reaches ${o.right}px.`,
    impact: null,
  }));
}
