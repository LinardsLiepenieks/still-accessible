import { test } from "node:test";
import assert from "node:assert/strict";
import { altProblem, nameProblem, normaliseName, semanticRules, type Candidate } from "./semantic.ts";

test("altProblem: F30's kinds of non-alternatives, and real descriptions left alone", () => {
  for (const alt of ["spacer", "Image", "picture 1", "0001", "Intro#1", "Oct.jpg", "sales\\oct\\top3.jpg", " ", "600x400", "placeholder"]) assert.ok(altProblem(alt), alt);
  for (const alt of ["", "Bakery storefront at dusk", "Logo of Tallyboard", "PDF format", "Chart of sales in October"]) assert.equal(altProblem(alt), null, alt);
  // From a generated page: a real description that mentions the word.
  assert.equal(altProblem("Placeholder preview of the Tallyboard timesheet showing a week of tracked hours"), null);
  assert.ok(altProblem("https://placehold.co/600x400"));
});

test("normaliseName trims case, spacing and arrows so 'Learn more →' matches Lighthouse's 'learn more'", () => {
  assert.equal(normaliseName("  Learn  More →"), "learn more");
  assert.equal(normaliseName("Read more…"), "read more");
});

test("nameProblem: symbols only, or a bare role word; a missing name is left to the structural engines", () => {
  assert.ok(nameProblem("×"));
  assert.ok(nameProblem("☰"));
  assert.ok(nameProblem("Button"));
  assert.equal(nameProblem(""), null);
  assert.equal(nameProblem("Close"), null);
  assert.equal(nameProblem("Add to cart"), null);
});

test("a generic link fails 2.4.4 without context, and only 2.4.9 (out of scope) with it", () => {
  const link = (linkContext: string): Candidate => ({ role: "link", name: "Learn more", path: "html > body > a", html: "<a>", tag: "a", alt: null, placeholder: null, labelled: false, linkContext });
  assert.deepEqual(semanticRules([link("")]).map((f) => [f.criterion, f.kind]), [["2.4.4", "violation"]]);
  assert.deepEqual(semanticRules([link("Pricing plans for teams")]).map((f) => [f.criterion, f.kind]), [["2.4.9", "out-of-scope"]]);
});
