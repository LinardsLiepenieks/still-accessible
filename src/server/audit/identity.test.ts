import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium, type Browser } from "playwright";
import type { DomNode } from "../../shared/types.ts";
import { bestAssignment, compareViolations, matchElements } from "./identity.ts";
import { domSnapshotter } from "./snapshot.ts";

let browser: Browser;
before(async () => (browser = await chromium.launch()));
after(async () => browser.close());

const page = (body: string, style = "") => `<!doctype html><html lang="en"><head><title>T</title><style>${style}</style></head><body>${body}</body></html>`;
const snap = (html: string): Promise<DomNode[]> => domSnapshotter.take(browser, html);

const features = `<section id="features"><h2>Features</h2><ul><li>Fast sync</li><li>Offline mode</li></ul><a href="/signup">Start free</a></section>`;
const pricing = `<section id="pricing"><h2>Pricing</h2><p>From 9 euros a month.</p><button class="btn">Buy now</button></section>`;

test("bestAssignment finds the highest-scoring one-to-one pairing, not the greedy one", () => {
  // Greedy takes row 0 → col 0 (0.9) and leaves row 1 with 0.1; the best total pairs 0→1, 1→0.
  assert.deepEqual(bestAssignment([[0.9, 0.8], [0.85, 0.1]]), [1, 0]);
  assert.deepEqual(bestAssignment([[0.2, 0.9, 0.1]]), [1]);
  assert.deepEqual(bestAssignment([[0.2], [0.9], [0.1]]), [-1, 0, -1]);
});

test("a reformatted page with a comment added matches everything as identical", async () => {
  const a = await snap(page(`<main>${features}${pricing}</main>`));
  const b = await snap(page(`<main>\n  <!-- sections -->\n  ${features.replace(/></g, ">\n  <")}\n${pricing}</main>`));
  const m = matchElements(a, b);
  assert.equal(m.elements.matched, b.length);
  assert.ok(m.matches.every((x) => x.how === "identical" && x.before === x.after));
});

test("a moved section keeps its elements, and a new section's elements are unmatched", async () => {
  const a = await snap(page(`<main>${features}${pricing}</main>`));
  const b = await snap(page(`<main>${pricing}<section><h2>Testimonials</h2><p>Great app.</p></section>${features}</main>`));
  const m = matchElements(a, b);
  const link = "html > body > main > section:nth-of-type(3) > a";
  assert.equal(m.partnerBefore.get(link), "html > body > main > section:nth-of-type(1) > a", "the moved link is the same link");
  assert.equal(m.partnerBefore.get("html > body > main > section:nth-of-type(1) > button"), "html > body > main > section:nth-of-type(2) > button");
  assert.equal(m.partnerBefore.get("html > body > main > section:nth-of-type(2) > p"), undefined, "the testimonial is new");
  assert.equal(m.partnerBefore.get("html > body > main"), "html > body > main");
});

test("an edited button is still the same button", async () => {
  const a = await snap(page(`<main>${features}${pricing}</main>`));
  const b = await snap(page(`<main>${features}${pricing.replace('<button class="btn">Buy now</button>', '<button class="btn btn-primary">Buy today</button>')}</main>`));
  const m = matchElements(a, b);
  const button = "html > body > main > section:nth-of-type(2) > button";
  assert.equal(m.partnerBefore.get(button), button);
  assert.equal(m.matches.find((x) => x.after === button)?.how, "similar");
});

test("three identical cards becoming two: two match, one is gone", async () => {
  const card = `<div class="card"><h3>Plan</h3><p>Details</p></div>`;
  const a = await snap(page(`<main>${card}${card}${card}</main>`));
  const b = await snap(page(`<main>${card}${card}</main>`));
  const m = matchElements(a, b);
  const cards = (side: "before" | "after") => new Set(m.matches.map((x) => x[side]).filter((p) => /div:nth-of-type\(\d\)$/.test(p)));
  assert.equal(cards("after").size, 2);
  assert.equal(cards("before").size, 2);
});

test("only a stylesheet changed: every body element matches identically, so a contrast failure there is a regression", async () => {
  const body = `<main>${features}${pricing}</main>`;
  const a = await snap(page(body, "p { color: #222 }"));
  const b = await snap(page(body, "p { color: #bbb }"));
  const m = matchElements(a, b);
  const p = "html > body > main > section:nth-of-type(2) > p";
  assert.equal(m.matches.find((x) => x.after === p)?.how, "identical");
  const changes = compareViolations(2, [], [{ criterion: "1.4.3", element: p }], m);
  assert.deepEqual(changes.map((c) => c.state), ["new-existing"]);
});

test("compareViolations: carried, new on a new or existing element, fixed, removed; and since follows the chain", () => {
  const matching = {
    partnerBefore: new Map([["a2", "a1"], ["b2", "b1"], ["c2", "c1"]]),
    partnerAfter: new Map([["a1", "a2"], ["b1", "b2"], ["c1", "c2"]]),
  };
  const before = [
    { criterion: "1.1.1", element: "a1" }, // carried
    { criterion: "1.4.3", element: "b1" }, // fixed: b survives without it
    { criterion: "2.4.4", element: "gone1" }, // removed with its element
  ];
  const after = [
    { criterion: "1.1.1", element: "a2" },
    { criterion: "4.1.2", element: "c2" }, // c existed without it: regression
    { criterion: "1.3.1", element: "new2" }, // on a new element
  ];
  const changes = compareViolations(3, before, after, matching, new Map([["1.1.1|a1", 1]]));
  const by = Object.fromEntries(changes.map((c) => [`${c.criterion}`, [c.state, c.since]]));
  assert.deepEqual(by, {
    "1.1.1": ["unchanged", 1],
    "4.1.2": ["new-existing", 3],
    "1.3.1": ["new-element", 3],
    "1.4.3": ["fixed", 2],
    "2.4.4": ["removed", 2],
  });
});

test("compareViolations: a carried violation on untouched markup persisted; on rewritten markup it was reproduced", () => {
  const matching = {
    partnerBefore: new Map([["a2", "a1"], ["b2", "b1"]]),
    partnerAfter: new Map([["a1", "a2"], ["b1", "b2"]]),
    matches: [
      { before: "a1", after: "a2", how: "identical" as const, score: 1 },
      { before: "b1", after: "b2", how: "similar" as const, score: 0.8 },
    ],
  };
  const v = [{ criterion: "1.1.1", element: "a1" }, { criterion: "1.1.1", element: "b1" }];
  const changes = compareViolations(2, v, [{ criterion: "1.1.1", element: "a2" }, { criterion: "1.1.1", element: "b2" }], matching);
  assert.deepEqual(changes.map((c) => [c.element, c.state, c.matchedHow]), [["a2", "unchanged", "identical"], ["b2", "unchanged", "similar"]]);
});
