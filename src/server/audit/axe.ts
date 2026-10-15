// Engine 1: axe-core, at a desktop width, with target-size (2.5.8) switched
// on: axe ships that rule disabled. Findings are mapped to success criteria
// from axe's wcagNNN tags; a rule with none is best practice, not WCAG.

import { AxeBuilder } from "@axe-core/playwright";
import { createRequire } from "node:module";
import type { Finding } from "../../shared/types.ts";
import type { Engine } from "./engines.ts";
import { withPage } from "./render.ts";

const VERSION: string = createRequire(import.meta.url)("axe-core/package.json").version;
const VIEWPORT = { width: 1280, height: 800 };
const OPTIONS = { rules: { "target-size": { enabled: true } } };
/** Bump when normaliseAxe changes what it saves, so pages are audited again. */
const NORMALISE = 2;

/** The parts of axe's result normalisation reads. */
export interface AxeRule {
  id: string;
  impact?: string | null;
  tags: string[];
  help: string;
  nodes: { target: unknown[]; html: string; failureSummary?: string }[];
}

/** "wcag143" → "1.4.3", "wcag1410" → "1.4.10"; level tags like "wcag2aa" aren't criteria. */
export function criteriaOf(tags: string[]): string[] {
  return tags.flatMap((t) => {
    const m = /^wcag(\d)(\d)(\d{1,2})$/.exec(t);
    return m ? [`${m[1]}.${m[2]}.${m[3]}`] : [];
  });
}

const selectorOf = (target: unknown[]) => target.map((t) => (Array.isArray(t) ? t.join(" >>> ") : String(t))).join(" >>> ");
/** axe's summary without its "Fix any of the following:" headings: just what's wrong. */
const summaryOf = (s: string | undefined) => s?.replace(/^\s*Fix (any|all) of the following:\s*$/gim, "").replace(/\n\s*\n/g, "\n").trim();
const short = (html: string) => (html.length > 300 ? html.slice(0, 300) + "…" : html);

/** One finding per criterion per element; axe's "incomplete" become review findings. */
export function normaliseAxe(violations: AxeRule[], incomplete: AxeRule[]): Finding[] {
  const out: Finding[] = [];
  const add = (rules: AxeRule[], review: boolean) => {
    for (const r of rules) {
      const criteria = criteriaOf(r.tags);
      for (const n of r.nodes) {
        const base = { engine: "axe" as const, rule: r.id, element: selectorOf(n.target), html: short(n.html), message: summaryOf(n.failureSummary) || r.help, impact: r.impact ?? null };
        if (criteria.length === 0) out.push({ ...base, criterion: null, kind: review ? "review" : "best-practice" });
        for (const c of criteria) out.push({ ...base, criterion: c, kind: review ? "review" : "violation" });
      }
    }
  };
  add(violations, false);
  add(incomplete, true);
  return out;
}

export const axeEngine: Engine = {
  id: "axe",
  version: VERSION,
  config: { options: OPTIONS, normalise: NORMALISE },
  viewport: VIEWPORT,
  run: (browser, html) =>
    withPage(browser, html, VIEWPORT, async ({ page, externalRequests, pageErrors }) => {
      const result = await new AxeBuilder({ page }).options(OPTIONS).analyze();
      return { findings: normaliseAxe(result.violations as AxeRule[], result.incomplete as AxeRule[]), externalRequests, pageErrors };
    }),
};
