// Real Chromium: the engines on small pages whose faults are known.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium, type Browser } from "playwright";
import { axeEngine, criteriaOf, normaliseAxe } from "./axe.ts";
import { ENGINES } from "./engines.ts";

let browser: Browser;
before(async () => (browser = await chromium.launch()));
after(async () => browser.close());

const page = (body: string, head = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>T</title>${head}</head><body><main>${body}</main></body></html>`;

test("criteriaOf reads success criteria from axe tags, not levels", () => {
  assert.deepEqual(criteriaOf(["wcag2a", "wcag111", "section508", "wcag21aa", "wcag1410", "wcag258"]), ["1.1.1", "1.4.10", "2.5.8"]);
});

test("normaliseAxe: one finding per criterion and element; no criterion is best practice; incomplete is review", () => {
  const rule = (id: string, tags: string[], targets: string[]) => ({ id, tags, help: id, impact: "serious", nodes: targets.map((t) => ({ target: [t], html: `<${t}>` })) });
  const f = normaliseAxe([rule("image-alt", ["wcag2a", "wcag111"], ["img#a", "img#b"]), rule("region", ["best-practice"], ["div"])], [rule("color-contrast", ["wcag143"], ["p"])]);
  assert.deepEqual(
    f.map((x) => [x.rule, x.criterion, x.kind, x.element]),
    [
      ["image-alt", "1.1.1", "violation", "img#a"],
      ["image-alt", "1.1.1", "violation", "img#b"],
      ["region", null, "best-practice", "div"],
      ["color-contrast", "1.4.3", "review", "p"],
    ],
  );
});

test("axe finds a missing alt and an undersized target (2.5.8, off by default in axe), and blocks outside requests", async () => {
  const html = page(
    `<h1>Hi</h1><img src="https://placehold.co/40x40"><p><a href="#a" style="display:inline-block;width:10px;height:10px;font-size:8px">a</a><a href="#b" style="display:inline-block;width:10px;height:10px;font-size:8px">b</a></p>`,
    `<link rel="stylesheet" href="https://fonts.example.com/x.css">`,
  );
  const r = await axeEngine.run!(browser, html);
  const counted = r.findings.filter((f) => f.kind === "violation").map((f) => f.criterion);
  assert.ok(counted.includes("1.1.1"), "missing alt");
  assert.ok(counted.includes("2.5.8"), "target size");
  assert.deepEqual(r.externalRequests, ["https://fonts.example.com/x.css"]);
});

test("reflow at 320px flags the element that makes the page scroll sideways, and nothing on a page that fits", async () => {
  const wide = await ENGINES.semantic.run!(browser, page(`<h1>Hi</h1><div class="row" style="width:900px">wide</div><div style="overflow-x:auto"><table style="width:900px"><tr><td>ok to scroll in a box</td></tr></table></div>`));
  assert.deepEqual(
    wide.findings.map((f) => [f.criterion, f.element]),
    [["1.4.10", "html > body > main > div:nth-of-type(1)"]],
  );
  const fits = await ENGINES.semantic.run!(browser, page(`<h1>Hi</h1><p style="max-width:100%">fits</p>`));
  assert.deepEqual(fits.findings, []);
});

test("page script errors are recorded", async () => {
  const r = await axeEngine.run!(browser, page(`<h1>Hi</h1><script>throw new Error("boom")</script>`));
  assert.equal(r.pageErrors.length, 1);
  assert.match(r.pageErrors[0], /boom/);
});
