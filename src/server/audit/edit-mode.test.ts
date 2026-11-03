import assert from "node:assert/strict";
import { test } from "node:test";
import { pageChange } from "./edit-mode.ts";

const page = Array.from({ length: 50 }, (_, i) => `<p>line ${i}</p>`).join("\n");

test("edit mode: a few changed lines is an edit, re-indentation is no change", () => {
  const edited = page.replace("<p>line 3</p>", "<p>changed</p>").replace(/^/gm, "  ");
  const c = pageChange(page, edited);
  assert.equal(c.mode, "edit");
  assert.equal(c.retained, 49 / 50);
});

test("edit mode: under 40% of the old lines kept is a rewrite (git diff -B's default)", () => {
  const rewritten = page.split("\n").map((l, i) => (i < 35 ? `<div>new ${i}</div>` : l)).join("\n");
  const c = pageChange(page, rewritten);
  assert.equal(c.retained, 15 / 50);
  assert.equal(c.mode, "rewrite");
});

test("edit mode: lines kept out of order only count once in order", () => {
  const lines = page.split("\n");
  const c = pageChange(page, [...lines.slice(25), ...lines.slice(0, 25)].join("\n"));
  assert.equal(c.retained, 25 / 50);
});
