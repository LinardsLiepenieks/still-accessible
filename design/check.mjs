// Screenshot every design direction in light + dark and audit it with axe.
// OUT=<dir> node design/check.mjs
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { startServer } from "../src/serve.ts";
const { server, url } = await startServer();
const b = await chromium.launch();
for (const f of ["a-labyrinth", "b-envisioning", "c-colour-lines"]) {
  for (const scheme of ["light", "dark"]) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme }); const p = await ctx.newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(e.message));
    await p.goto(`${url}/design/directions/${f}.html`, { waitUntil: "networkidle" });
    await p.screenshot({ path: `${process.env.OUT}/${f}-${scheme}.png`, fullPage: true });
    const r = await new AxeBuilder({ page: p }).options({ rules: { "target-size": { enabled: true } } }).analyze();
    console.log(f, scheme, "errors:", errs.length ? errs : 0, "violations:", r.violations.map((v) => `${v.id}(${v.nodes.length})`).join(" ") || "none");
    await ctx.close();
  }
}
await b.close(); server.close();
