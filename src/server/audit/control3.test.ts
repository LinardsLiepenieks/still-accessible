import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium, type Browser } from "playwright";
import { loadPages, makeCase, scoreCase } from "./control3.ts";

let browser: Browser;
before(async () => (browser = await chromium.launch()));
after(async () => browser.close());

test("Control 3: the true pairing comes from the hidden ids, which the matcher never sees", async () => {
  const [page] = loadPages();
  const c = await makeCase(browser, page, "add-section", 1);
  assert.ok(c.before.every((n) => n.attrs.every(([k]) => k !== "data-c3")) && c.after.every((n) => n.attrs.every(([k]) => k !== "data-c3")));
  assert.equal(c.truth.size, c.before.length, "adding a section keeps every element");
  assert.ok(c.after.length > c.before.length);
});

test("Control 3: a reformat and a moved section come out entirely right", async () => {
  const [page] = loadPages();
  for (const kind of ["reformat", "move-section"] as const) {
    const r = scoreCase(await makeCase(browser, page, kind, 1));
    assert.deepEqual(r.violations.filter((v) => v.truth !== v.found), [], kind);
    assert.equal(r.elements.correct, r.elements.truePairs, kind);
  }
});
