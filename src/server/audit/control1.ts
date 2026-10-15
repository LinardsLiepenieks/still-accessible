// Control 1: the semantic checks against WCAG's own examples
// (fixtures/control-1/fixtures.json). Each fixture is rendered in Chromium
// and the checks are run on it; a failing example must produce the expected
// number of findings, a passing one none. Per rule: true positives, false
// positives, false negatives, precision and recall.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright";
import { withPage } from "./render.ts";
import { candidatesOf, semanticRules } from "./semantic.ts";

export const FIXTURES = join(import.meta.dirname, "../../../fixtures/control-1/fixtures.json");

export interface Fixture {
  id: string;
  rule: string;
  criterion: string;
  expect: number;
  source: string;
  derived: string | null;
  html: string;
}

export interface FixtureResult extends Fixture {
  found: number;
  ok: boolean;
}

export interface RuleScore {
  rule: string;
  criterion: string;
  fixtures: number;
  tp: number;
  fp: number;
  fn: number;
  precision: number | null;
  recall: number | null;
}

export const loadFixtures = (): Fixture[] => JSON.parse(readFileSync(FIXTURES, "utf8")).fixtures;

const pageOf = (body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fixture</title></head><body><main>${body}</main></body></html>`;

export async function runControl1(browser: Browser, fixtures = loadFixtures()): Promise<{ results: FixtureResult[]; scores: RuleScore[] }> {
  const results: FixtureResult[] = [];
  for (const f of fixtures) {
    const findings = await withPage(browser, pageOf(f.html), { width: 1280, height: 800 }, async ({ page }) => semanticRules(await candidatesOf(page)));
    const found = findings.filter((x) => x.rule === f.rule && x.criterion === f.criterion).length;
    results.push({ ...f, found, ok: found === f.expect });
  }
  const keys = [...new Set(results.map((r) => `${r.rule}|${r.criterion}`))];
  const scores = keys.map((k): RuleScore => {
    const mine = results.filter((r) => `${r.rule}|${r.criterion}` === k);
    const tp = mine.reduce((n, r) => n + Math.min(r.found, r.expect), 0);
    const fp = mine.reduce((n, r) => n + Math.max(0, r.found - r.expect), 0);
    const fn = mine.reduce((n, r) => n + Math.max(0, r.expect - r.found), 0);
    return { rule: mine[0].rule, criterion: mine[0].criterion, fixtures: mine.length, tp, fp, fn, precision: tp + fp ? tp / (tp + fp) : null, recall: tp + fn ? tp / (tp + fn) : null };
  });
  return { results, scores };
}

const pct = (x: number | null) => (x === null ? "n/a" : `${(x * 100).toFixed(0)}%`);

export function reportOf({ results, scores }: { results: FixtureResult[]; scores: RuleScore[] }, when: string): string {
  return [
    "# Control 1: semantic checks against WCAG's examples",
    "",
    `Generated ${when} by \`npm run control1\` from \`fixtures/control-1/fixtures.json\`. Each fixture is copied from the cited WCAG 2.2 technique or WAI tutorial example (\"derived\" says what was changed), rendered in Chromium, and checked. A failing example must give the expected number of findings; a passing one, none.`,
    "",
    "| Rule | Criterion | Fixtures | TP | FP | FN | Precision | Recall |",
    "|---|---|---|---|---|---|---|---|",
    ...scores.map((s) => `| ${s.rule} | ${s.criterion} | ${s.fixtures} | ${s.tp} | ${s.fp} | ${s.fn} | ${pct(s.precision)} | ${pct(s.recall)} |`),
    "",
    "## Fixtures",
    "",
    "| Fixture | Rule | Expected | Found | | Source |",
    "|---|---|---|---|---|---|",
    ...results.map((r) => `| ${r.id} | ${r.rule} ${r.criterion} | ${r.expect} | ${r.found} | ${r.ok ? "✓" : "✗"} | [${r.source.replace(/^https:\/\/www\.w3\.org\/WAI\/(WCAG22\/Techniques\/)?/, "")}](${r.source})${r.derived ? ` (derived: ${r.derived})` : ""} |`),
    "",
    "Caveat: the corpus is small and comes from the examples WCAG publishes, so it shows the checks do what WCAG's examples say, not how often they're right on generated pages. That needs fault injection into real pages.",
    "",
  ].join("\n");
}
