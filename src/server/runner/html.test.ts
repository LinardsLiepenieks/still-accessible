import { test } from "node:test";
import assert from "node:assert/strict";
import { splitPage } from "./html.ts";

const DOC = "<!doctype html>\n<html><body>hi</body></html>";

test("a reply that is only the page becomes one code part", () => {
  const r = splitPage([{ kind: "thinking", text: null }, { kind: "text", text: DOC }], "turn-1.html");
  assert.equal(r.html, DOC + "\n");
  assert.deepEqual(r.parts, [{ kind: "thinking", text: null }, { kind: "code", language: "html", file: "turn-1.html", chars: DOC.length + 1 }]);
});

test("prose around a fenced page stays as text, in place", () => {
  const r = splitPage([{ kind: "text", text: "Here you go:\n```html\n" + DOC + "\n```\nI moved the hours." }], "turn-2.html");
  assert.equal(r.html, DOC + "\n");
  assert.deepEqual(r.parts.map((p) => p.kind), ["text", "code", "text"]);
  assert.deepEqual([r.parts[0], r.parts[2]], [{ kind: "text", text: "Here you go:" }, { kind: "text", text: "I moved the hours." }]);
});

test("an unfenced page with prose before and after is cut at <!doctype> and the last </html>", () => {
  const r = splitPage([{ kind: "text", text: "Sure.\n" + DOC + "\nDone." }], "turn-1.html");
  assert.equal(r.html, DOC + "\n");
  assert.deepEqual(r.parts.map((p) => p.kind), ["text", "code", "text"]);
});

test("no page: everything stays as it came, html is null", () => {
  const parts = [{ kind: "text" as const, text: "Which colours would you like?" }, { kind: "text" as const, text: "```css\nbody{}\n```" }];
  const r = splitPage(parts, "turn-1.html");
  assert.equal(r.html, null);
  assert.deepEqual(r.parts, parts);
});

test("only the first page is cut out; a second stays as text", () => {
  const r = splitPage([{ kind: "text", text: DOC }, { kind: "text", text: DOC }], "turn-1.html");
  assert.deepEqual(r.parts.map((p) => p.kind), ["code", "text"]);
});
