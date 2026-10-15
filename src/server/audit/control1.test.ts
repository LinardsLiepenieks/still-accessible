import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium, type Browser } from "playwright";
import { runControl1 } from "./control1.ts";

let browser: Browser;
before(async () => (browser = await chromium.launch()));
after(async () => browser.close());

test("Control 1: every WCAG example comes out as WCAG says", async () => {
  const { results } = await runControl1(browser);
  const wrong = results.filter((r) => !r.ok).map((r) => `${r.id}: expected ${r.expect}, found ${r.found}`);
  assert.deepEqual(wrong, []);
});
