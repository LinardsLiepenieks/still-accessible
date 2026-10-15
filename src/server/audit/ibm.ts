// Engine 3: IBM Equal Access (accessibility-checker-engine), a third
// independent rule set, run with its WCAG 2.2 (A & AA) rule set at a desktop
// width. Results carry a rule id and a [level, outcome] pair; the rule set's
// own checkpoints map each rule to its success criteria. VIOLATION + FAIL
// counts; POTENTIAL and MANUAL are review; RECOMMENDATION is best practice.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { Finding } from "../../shared/types.ts";
import { installElementPath } from "./element.ts";
import type { Engine } from "./engines.ts";
import { kindOf, shortHtml } from "./finding.ts";
import { withPage } from "./render.ts";

const require = createRequire(import.meta.url);
const ROOT = dirname(require.resolve("accessibility-checker-engine/package.json"));
const VERSION: string = require("accessibility-checker-engine/package.json").version;
const SCRIPT = readFileSync(join(ROOT, "ace.js"), "utf8");
const RULESET = "WCAG_2_2";
const VIEWPORT = { width: 1280, height: 800 };
/** Bump when normaliseIbm changes what it saves. */
const NORMALISE = 1;

/** One non-passing IBM result, with its element already named in the page. */
export interface IbmResult {
  ruleId: string;
  /** [level, outcome], e.g. ["VIOLATION", "FAIL"]. */
  value: [string, string];
  message: string;
  snippet: string;
  xpath: string;
  element: string | null;
}

function outcomeOf([level, outcome]: [string, string]): "fail" | "review" | "advice" {
  if (level === "RECOMMENDATION") return "advice";
  return level === "VIOLATION" && outcome === "FAIL" ? "fail" : "review";
}

/** One finding per criterion the rule maps to; a rule outside the rule set's checkpoints has none. */
export function normaliseIbm(results: IbmResult[], criteriaByRule: Record<string, string[]>): Finding[] {
  return results.flatMap((r) => {
    const base = { engine: "ibm" as const, rule: r.ruleId, element: r.element ?? r.xpath, engineRef: r.xpath, html: shortHtml(r.snippet), message: r.message, impact: r.value[0].toLowerCase() };
    const criteria = criteriaByRule[r.ruleId] ?? [];
    const outcome = outcomeOf(r.value);
    if (criteria.length === 0) return [{ ...base, criterion: null, kind: kindOf(null, outcome) }];
    return criteria.map((c): Finding => ({ ...base, criterion: c, kind: kindOf(c, outcome) }));
  });
}

export const ibmEngine: Engine = {
  id: "ibm",
  version: VERSION,
  config: { ruleset: RULESET, normalise: NORMALISE },
  viewport: VIEWPORT,
  run: (browser, html) =>
    withPage(browser, html, VIEWPORT, async ({ page, externalRequests, pageErrors }) => {
      await installElementPath(page);
      await page.addScriptTag({ content: SCRIPT });
      const { results, criteriaByRule } = await page.evaluate(async (ruleset) => {
        type Raw = { ruleId: string; value: [string, string]; message: string; snippet: string; path?: { dom?: string }; node?: Node };
        const w = window as unknown as {
          ace: { Checker: new () => { check: (d: Document, r: string[]) => Promise<{ results: Raw[] }>; getGuidelines: () => { id: string; checkpoints: { num: string; rules?: { id: string }[] }[] }[] } };
          __saPath: (n: Node | null) => string | null;
        };
        const checker = new w.ace.Checker();
        const report = await checker.check(document, [ruleset]);
        const byRule: Record<string, string[]> = {};
        for (const cp of checker.getGuidelines().find((g) => g.id === ruleset)?.checkpoints ?? []) {
          for (const rule of cp.rules ?? []) (byRule[rule.id] ??= []).includes(cp.num) || byRule[rule.id].push(cp.num);
        }
        return {
          criteriaByRule: byRule,
          results: report.results
            .filter((r) => r.value[1] !== "PASS")
            .map((r) => ({ ruleId: r.ruleId, value: r.value, message: r.message, snippet: r.snippet, xpath: r.path?.dom ?? "", element: r.node ? w.__saPath(r.node) : null })),
        };
      }, RULESET);
      return { findings: normaliseIbm(results, criteriaByRule), externalRequests, pageErrors };
    }),
};
