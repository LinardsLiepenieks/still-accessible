// Engine 1: axe-core, at a desktop width, with target-size (2.5.8) switched
// on: axe ships that rule disabled. Findings are mapped to success criteria
// from axe's wcagNNN tags; a rule with none is best practice, not WCAG.
// Elements are named by the shared element path, so other engines' findings
// on the same element match.

import { AxeBuilder } from "@axe-core/playwright";
import { createRequire } from "node:module";
import type { Finding } from "../../shared/types.ts";
import { pathsOfSelectors } from "./element.ts";
import type { Engine } from "./engines.ts";
import { kindOf, shortHtml } from "./finding.ts";
import { withPage } from "./render.ts";

const VERSION: string = createRequire(import.meta.url)("axe-core/package.json").version;
const VIEWPORT = { width: 1280, height: 800 };
const OPTIONS = { rules: { "target-size": { enabled: true } } };
/** Bump when normaliseAxe changes what it saves, so pages are audited again. */
const NORMALISE = 3;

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
/** Every node's selector, for resolving to element paths in the page. */
export const selectorsOf = (rules: AxeRule[]) => [...new Set(rules.flatMap((r) => r.nodes.map((n) => selectorOf(n.target))))];

/**
 * One finding per criterion per element; axe's "incomplete" become review
 * findings. `paths` maps axe's selectors to element paths; a selector the page
 * can't resolve (inside a frame or shadow root) keeps axe's own.
 */
export function normaliseAxe(violations: AxeRule[], incomplete: AxeRule[], paths: Map<string, string | null> = new Map()): Finding[] {
  const out: Finding[] = [];
  const add = (rules: AxeRule[], review: boolean) => {
    for (const r of rules) {
      const criteria = criteriaOf(r.tags);
      for (const n of r.nodes) {
        const ref = selectorOf(n.target);
        const base = { engine: "axe" as const, rule: r.id, element: paths.get(ref) ?? ref, engineRef: ref, html: shortHtml(n.html), message: summaryOf(n.failureSummary) || r.help, impact: r.impact ?? null };
        const outcome = review ? "review" : "fail";
        if (criteria.length === 0) out.push({ ...base, criterion: null, kind: kindOf(null, outcome) });
        for (const c of criteria) out.push({ ...base, criterion: c, kind: kindOf(c, outcome) });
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
      const [violations, incomplete] = [result.violations as AxeRule[], result.incomplete as AxeRule[]];
      const selectors = selectorsOf([...violations, ...incomplete]);
      const resolved = await pathsOfSelectors(page, selectors);
      const paths = new Map(selectors.map((s, i) => [s, resolved[i]]));
      return { findings: normaliseAxe(violations, incomplete, paths), externalRequests, pageErrors };
    }),
};
