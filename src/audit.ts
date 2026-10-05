// Render every generated turn in real Chromium and audit it.
//
//   npm run audit                    → every turn without an audit yet
//   npm run audit -- runs/<run>      → one run (or brief); --force re-audits
//
// Writes turn-<n>.audit.json next to each turn-<n>.html. Engine 1 is axe-core
// with target-size (WCAG 2.2 2.5.8) switched on: axe ships it disabled.

import { AxeBuilder } from "@axe-core/playwright";
import { chromium, type Route } from "playwright";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { startServer } from "./serve.ts";

const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: { force: { type: "boolean", default: false } },
});

const VIEWPORT = { width: 1280, height: 800 };
const root = positionals[0] ?? "runs";
const pages = readdirSync(root, { recursive: true, encoding: "utf8" })
  .filter((f) => /(^|\/)turn-\d+\.html$/.test(f))
  .map((f) => join(root, f))
  .filter((f) => args.force || !existsSync(f.replace(/\.html$/, ".audit.json")))
  .sort();

if (pages.length === 0) {
  console.log("nothing to audit");
  process.exit(0);
}

const { server, url } = await startServer();
const browser = await chromium.launch();

for (const file of pages) {
  const context = await browser.newContext({ viewport: VIEWPORT });
  const page = await context.newPage();
  const external: string[] = [];
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  // Pages must be self-contained. Placeholder images are served locally at
  // their requested size so layout stays realistic; anything else external
  // is blocked and recorded as an instruction violation.
  await page.route("**/*", (route: Route) => {
    const req = new URL(route.request().url());
    if (req.origin === url) return route.continue();
    const size = req.hostname === "placehold.co" && req.pathname.match(/(\d+)x(\d+)/);
    if (size) return route.fulfill({ contentType: "image/svg+xml", body: placeholder(+size[1], +size[2]) });
    external.push(req.href);
    return route.abort();
  });

  await page.goto(`${url}/${relative(".", file)}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);

  const result = await new AxeBuilder({ page }).options({ rules: { "target-size": { enabled: true } } }).analyze();

  const audit = {
    file,
    auditedAt: new Date().toISOString(),
    viewport: VIEWPORT,
    externalRequests: external,
    pageErrors,
    engines: {
      axe: {
        version: result.testEngine.version,
        violations: result.violations.map((v) => ({
          rule: v.id,
          impact: v.impact,
          tags: v.tags,
          help: v.help,
          nodes: v.nodes.map((n) => ({ target: n.target, html: n.html, summary: n.failureSummary })),
        })),
        incomplete: result.incomplete.map((v) => ({ rule: v.id, nodes: v.nodes.length })),
        passes: result.passes.length,
      },
    },
  };
  writeFileSync(file.replace(/\.html$/, ".audit.json"), JSON.stringify(audit, null, 2));

  const nodes = audit.engines.axe.violations.reduce((n, v) => n + v.nodes.length, 0);
  console.log(`${file}  ${audit.engines.axe.violations.length} rules / ${nodes} nodes${external.length ? `  ⚠ ${external.length} external` : ""}`);
  await context.close();
}

await browser.close();
server.close();

function placeholder(w: number, h: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#ccc"/></svg>`;
}
