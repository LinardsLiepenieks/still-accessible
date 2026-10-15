// Control 3 report: scores the identity matcher on scripted edits of real
// pages and writes fixtures/control-3/REPORT.md.
//
//   npm run control3

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { reportOf, runControl3 } from "./server/audit/control3.ts";

const browser = await chromium.launch();
try {
  const started = Date.now();
  const cases = await runControl3(browser);
  const file = join(import.meta.dirname, "../fixtures/control-3/REPORT.md");
  const report = reportOf(cases, new Date().toISOString().slice(0, 10));
  writeFileSync(file, report);
  console.log(report.split("\n").filter((l) => l.startsWith("| Violation states") || l.startsWith("| Element pairs") || l.startsWith("| True element")).join("\n"));
  console.log(`${cases.length} page pairs in ${((Date.now() - started) / 1000).toFixed(0)} s; wrote ${file}`);
} finally {
  await browser.close();
}
