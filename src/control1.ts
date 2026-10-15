// Control 1 report: runs the semantic checks against WCAG's examples and
// writes fixtures/control-1/REPORT.md.
//
//   npm run control1

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { reportOf, runControl1 } from "./server/audit/control1.ts";

const browser = await chromium.launch();
try {
  const run = await runControl1(browser);
  const file = join(import.meta.dirname, "../fixtures/control-1/REPORT.md");
  writeFileSync(file, reportOf(run, new Date().toISOString().slice(0, 10)));
  for (const s of run.scores) console.log(`${s.rule.padEnd(24)} ${s.criterion.padEnd(6)} TP ${s.tp}  FP ${s.fp}  FN ${s.fn}`);
  const bad = run.results.filter((r) => !r.ok);
  for (const r of bad) console.log(`✗ ${r.id}: expected ${r.expect}, found ${r.found}`);
  console.log(`wrote ${file}`);
  process.exitCode = bad.length ? 1 : 0;
} finally {
  await browser.close();
}
