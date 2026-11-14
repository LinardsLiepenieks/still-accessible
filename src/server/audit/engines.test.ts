// Real Chromium: the engines on small pages whose faults are known.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium, type Browser } from "playwright";
import { axeEngine, criteriaOf, normaliseAxe } from "./axe.ts";
import { ENGINES } from "./engines.ts";
import { normaliseHtmlcs, parseCode } from "./htmlcs.ts";
import { normaliseIbm } from "./ibm.ts";
import { cellOf } from "./summarize.ts";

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

/** A page with known structural faults: no alt, an input labelled only by its placeholder, an empty button, low contrast. */
const FAULTY = page(
  `<h1>Hi</h1><img src="https://placehold.co/40x40"><form><input placeholder="Email"><button></button></form><p style="color:#aaa;background:#fff">low contrast</p>`,
);

test("parseCode reads criterion and technique from HTML_CodeSniffer codes", () => {
  assert.deepEqual(parseCode("WCAG2AA.Principle1.Guideline1_1.1_1_1.H37"), { criterion: "1.1.1", rule: "H37" });
  assert.deepEqual(parseCode("WCAG2AA.Principle1.Guideline1_4.1_4_10.C32,C31"), { criterion: "1.4.10", rule: "C32,C31" });
  assert.deepEqual(parseCode("WCAG2AA.Principle4.Guideline4_1.4_1_2.H91.Button.Name"), { criterion: "4.1.2", rule: "H91.Button.Name" });
});

test("HTML_CodeSniffer: errors count, warnings are review, notices are only tallied", () => {
  const m = (type: number, code: string) => ({ type, code, msg: "m", element: "html > body", html: "<b>" });
  const r = normaliseHtmlcs([m(1, "WCAG2AA.Principle1.Guideline1_1.1_1_1.H37"), m(2, "WCAG2AA.Principle1.Guideline1_3.1_3_1.H48"), m(3, "WCAG2AA.Principle2.Guideline2_4.2_4_2.H25.2"), m(3, "x")]);
  assert.deepEqual(r.findings.map((f) => [f.criterion, f.kind]), [["1.1.1", "violation"], ["1.3.1", "review"]]);
  assert.equal(r.notices, 2);
});

test("HTML_CodeSniffer: a link to a missing id is review, not a violation", () => {
  const r = normaliseHtmlcs([{ type: 1, code: "WCAG2AA.Principle2.Guideline2_4.2_4_1.G1,G123,G124.NoSuchID", msg: "m", element: "html > body > a", html: "<a>" }]);
  assert.deepEqual(r.findings.map((f) => [f.criterion, f.kind]), [["2.4.1", "review"]]);
});

test("IBM: FAIL counts per mapped criterion; POTENTIAL is review; RECOMMENDATION is best practice; AAA is out of scope", () => {
  const r = (ruleId: string, value: [string, string]) => ({ ruleId, value, message: "m", snippet: "<x>", xpath: "/html[1]", element: "html" });
  const f = normaliseIbm(
    [r("img_alt_exists", ["VIOLATION", "FAIL"]), r("input_label_visible", ["VIOLATION", "POTENTIAL"]), r("style_hc", ["RECOMMENDATION", "MANUAL"]), r("aaa_rule", ["VIOLATION", "FAIL"])],
    { img_alt_exists: ["1.1.1", "4.1.2"], input_label_visible: ["2.5.3"], aaa_rule: ["2.4.9"] },
  );
  assert.deepEqual(
    f.map((x) => [x.rule, x.criterion, x.kind]),
    [
      ["img_alt_exists", "1.1.1", "violation"],
      ["img_alt_exists", "4.1.2", "violation"],
      ["input_label_visible", "2.5.3", "review"],
      ["style_hc", null, "best-practice"],
      ["aaa_rule", "2.4.9", "out-of-scope"],
    ],
  );
});

test("HTML_CodeSniffer survives an autocomplete input: no crash on a type-less input, a real mismatch still reported", async () => {
  const page = (input: string) => `<!doctype html><html lang="en"><head><title>t</title></head><body><main><label for="a">Name</label>${input}</main></body></html>`;
  const h98 = (r: { findings: { rule: string }[] }) => r.findings.filter((f) => f.rule.includes("H98"));
  const typeless = await ENGINES.htmlcs.run!(browser, page(`<input id="a" autocomplete="name">`));
  assert.deepEqual(h98(typeless), [], "an input with no type is a text field");
  const wrong = await ENGINES.htmlcs.run!(browser, page(`<input id="a" type="email" autocomplete="name">`));
  assert.equal(h98(wrong).length, 1, "a name autocomplete on an email field is still flagged");
});

test("all three engines find the known faults in real Chromium, and name the same element the same way", async () => {
  const [axe, htmlcs, ibm] = await Promise.all([ENGINES.axe, ENGINES.htmlcs, ENGINES.ibm].map((e) => e.run!(browser, FAULTY)));
  const counted = (r: typeof axe) => new Set(r.findings.filter((f) => f.kind === "violation").map((f) => `${f.criterion}|${f.element}`));
  const img = "1.1.1|html > body > main > img";
  for (const [name, r] of Object.entries({ axe, htmlcs, ibm })) {
    assert.ok(counted(r).has(img), `${name} finds the missing alt on the same element path`);
    assert.ok([...counted(r)].some((k) => k.startsWith("1.4.3|html > body > main > p")), `${name} finds the low contrast`);
    assert.deepEqual(r.externalRequests, [], `${name} loads nothing from outside`);
  }
  assert.ok((htmlcs.notices ?? 0) > 0, "HTML_CodeSniffer notices are tallied");

  // Across engines the same criterion × element counts once.
  const audits = [axe, htmlcs, ibm].map((r) => ({ status: "ok", findings: r.findings }) as never);
  const union = new Set([...counted(axe), ...counted(htmlcs), ...counted(ibm)]);
  assert.equal(cellOf(audits), union.size);
  assert.ok(union.size < counted(axe).size + counted(htmlcs).size + counted(ibm).size, "overlapping findings were merged");
});
