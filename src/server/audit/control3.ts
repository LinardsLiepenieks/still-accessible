// Control 3: the identity matcher against edits whose answer is known.
// Real generated pages (fixtures/control-3/pages/) are opened in Chromium,
// every element is tagged with a hidden id, and a scripted edit of the kind
// models make between turns (move a section, reword a link, add a section…)
// is applied in place. The ids say which element is which after the edit, so
// the truth is known; the ids are removed before the matcher sees anything.
// Violations are planted on both sides (some kept, some fixed, some new, half
// of them on elements the edit touched) and
// the matcher's states are scored against the states the ids imply, then
// again at other similarity thresholds.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser } from "playwright";
import type { DomNode, ViolationState } from "../../shared/types.ts";
import { compareViolations, MATCHER, matchElements, type MatcherConfig, type Violation } from "./identity.ts";
import { withPage } from "./render.ts";
import { SNAPSHOT, snapshotPage } from "./snapshot.ts";

export const PAGES = join(import.meta.dirname, "../../../fixtures/control-3/pages");

/** The edits, each modelled on what models did between turns in the first real runs. */
export const EDITS = {
  reformat: "comments and whitespace added throughout; nothing else changes",
  "add-section": "a new section with a heading, text and three cards, inserted between two sections",
  "move-section": "one section moved to another place on the page",
  reword: "the text of one to three links, buttons or headings rewritten",
  restyle: "class names changed on two to four elements",
  remove: "one card, list item or link removed",
  "duplicate-card": "a card or list item copied (a fourth plan, another testimonial)",
  wrap: "a section's contents wrapped in an extra container",
  "rewrite-section": "about half the texts and classes in one section changed",
  "move-and-reword": "a section moved and some of its texts rewritten",
} as const;

export type EditKind = keyof typeof EDITS;

/** Runs in the page: applies one edit, choosing targets with a seeded generator. */
function edit(kind: string, seed: number): void {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
  const WORDS = ["harbour", "quiet", "ledger", "orbit", "maple", "signal", "copper", "meadow", "lantern", "pivot", "summit", "canvas"];
  const phrase = (n: number) => Array.from({ length: n }, () => pick(WORDS)).join(" ");
  const all = (sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll(sel)) as HTMLElement[];
  const sections = () => {
    const main = document.querySelector("main") ?? document.body;
    const xs = Array.from(main.children).filter((e) => e.querySelectorAll("*").length >= 3 && !["SCRIPT", "STYLE"].includes(e.tagName)) as HTMLElement[];
    return xs.length >= 2 ? xs : (Array.from(document.body.children).filter((e) => e.querySelectorAll("*").length >= 3) as HTMLElement[]);
  };
  const ownText = (e: Element) => Array.from(e.childNodes).filter((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
  const texts = (root: ParentNode = document) => all("a, button, h1, h2, h3, h4, p, li, span, label", root).filter((e) => ownText(e).length > 0);
  const reword = (e: Element) => {
    const t = ownText(e)[0];
    const n = Math.max(1, (t.textContent ?? "").trim().split(/\s+/).length);
    t.textContent = phrase(Math.min(n + 1, 8));
  };
  const restyle = (e: Element) => {
    const cls = Array.from(e.classList);
    if (cls.length) e.classList.remove(pick(cls));
    e.classList.add(`tone-${pick(WORDS)}`);
  };
  const forget = (e: Element) => [e, ...Array.from(e.querySelectorAll("*"))].forEach((x) => x.removeAttribute("data-c3"));
  const items = () => all("li, article, a, [class*=card], [class*=plan], [class*=item]").filter((e) => e !== document.body && !e.closest("head"));
  const move = () => {
    const xs = sections();
    const from = pick(xs.slice(1));
    const to = pick(xs.filter((x) => x !== from && x !== from.nextElementSibling));
    to.before(from);
    return from;
  };

  if (kind === "reformat") {
    for (const e of all("body *")) {
      if (rnd() < 0.3) e.before(document.createComment(` ${phrase(2)} `));
      if (rnd() < 0.5) e.after(document.createTextNode("\n    "));
    }
  } else if (kind === "add-section") {
    const sec = document.createElement("section");
    sec.className = "features-extra";
    sec.innerHTML = `<h2>${phrase(3)}</h2><p>${phrase(8)}</p><div class="grid">${[1, 2, 3].map(() => `<div class="card"><h3>${phrase(2)}</h3><p>${phrase(6)}</p><a href="#">${phrase(2)}</a></div>`).join("")}</div>`;
    pick(sections()).after(sec);
  } else if (kind === "move-section") {
    move();
  } else if (kind === "reword") {
    const xs = texts();
    for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) reword(pick(xs));
  } else if (kind === "restyle") {
    const xs = all("body *").filter((e) => e.classList.length > 0);
    for (let i = 0, n = 2 + Math.floor(rnd() * 3); i < n; i++) restyle(pick(xs));
  } else if (kind === "remove") {
    pick(items()).remove();
  } else if (kind === "duplicate-card") {
    const x = pick(items().filter((e) => e.parentElement && e.parentElement.children.length >= 2));
    const copy = x.cloneNode(true) as HTMLElement;
    forget(copy);
    x.parentElement!.append(copy);
  } else if (kind === "wrap") {
    const sec = pick(sections());
    const box = document.createElement("div");
    box.className = "container";
    box.append(...Array.from(sec.childNodes));
    sec.append(box);
  } else if (kind === "rewrite-section") {
    const sec = pick(sections());
    for (const e of texts(sec)) if (rnd() < 0.5) reword(e);
    for (const e of all("*", sec)) if (e.classList.length && rnd() < 0.5) restyle(e);
  } else if (kind === "move-and-reword") {
    const sec = move();
    for (const e of texts(sec)) if (rnd() < 0.4) reword(e);
  }
}

/** A page's snapshot with the hidden ids taken out of the attributes, and each node's id. */
function untag(nodes: DomNode[]): { nodes: DomNode[]; ids: (string | null)[] } {
  const ids = nodes.map((n) => n.attrs.find(([k]) => k === "data-c3")?.[1] ?? null);
  return { nodes: nodes.map((n) => ({ ...n, attrs: n.attrs.filter(([k]) => k !== "data-c3") })), ids };
}

/** Node's seeded generator, for planting violations. */
function generator(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CRITERIA = ["1.1.1", "1.4.3", "2.4.4", "4.1.2"];
const PLANTABLE = new Set(["a", "button", "img", "svg", "p", "h1", "h2", "h3", "h4", "span", "li", "input", "label"]);

/** One edited page pair, ready for the matcher: snapshots, the true pairing, and planted violations. */
export interface Case {
  page: string;
  edit: EditKind;
  seed: number;
  before: DomNode[];
  after: DomNode[];
  /** after path → before path, from the hidden ids. */
  truth: Map<string, string>;
  violationsBefore: Violation[];
  violationsAfter: Violation[];
  touched: { before: Set<string>; after: Set<string> };
}

/**
 * The elements the edit touched, on each side: no partner, or a partner with a
 * different path, attributes or text. A violation on one of these is the hard
 * case; on an untouched element the matcher only has to see that nothing changed.
 */
function touchedOf(before: DomNode[], after: DomNode[], truth: Map<string, string>): { before: Set<string>; after: Set<string> } {
  const byPath = new Map(before.map((n) => [n.path, n]));
  const same = (a: DomNode, b: DomNode) => a.path === b.path && a.text === b.text && JSON.stringify(a.attrs) === JSON.stringify(b.attrs);
  const out = { before: new Set<string>(), after: new Set<string>() };
  const partnered = new Set<string>();
  for (const a of after) {
    const b = truth.has(a.path) ? byPath.get(truth.get(a.path)!) : undefined;
    if (b) partnered.add(b.path);
    if (!b || !same(a, b)) {
      out.after.add(a.path);
      if (b) out.before.add(b.path);
    }
  }
  for (const b of before) if (!partnered.has(b.path)) out.before.add(b.path);
  return out;
}

/**
 * Plants violations: about ten on the page before, half of them on elements
 * the edit touched; after the edit each one on a surviving element is kept or
 * fixed, a few are added on surviving elements that had none (regressions),
 * and a few on new elements.
 */
function plant(before: DomNode[], after: DomNode[], truth: Map<string, string>, touched: { before: Set<string>; after: Set<string> }, seed: number): { violationsBefore: Violation[]; violationsAfter: Violation[] } {
  const rnd = generator(seed);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
  const shown = (n: DomNode) => PLANTABLE.has(n.tag) && n.box !== null;
  const beforeEls = before.filter(shown).map((n) => n.path);
  const beforeTouched = beforeEls.filter((p) => touched.before.has(p));
  const vb: Violation[] = [];
  for (let i = 0; i < 10 && beforeEls.length; i++) vb.push({ criterion: pick(CRITERIA), element: pick(i % 2 && beforeTouched.length ? beforeTouched : beforeEls) });
  const keyB = new Set<string>();
  const violationsBefore = vb.filter((v) => !keyB.has(`${v.criterion}|${v.element}`) && keyB.add(`${v.criterion}|${v.element}`));
  const toAfter = new Map([...truth].map(([a, b]) => [b, a]));
  const va: Violation[] = [];
  for (const v of violationsBefore) {
    const a = toAfter.get(v.element);
    if (a && rnd() < 0.7) va.push({ criterion: v.criterion, element: a });
  }
  const survivors = after.filter((n) => shown(n) && truth.has(n.path)).map((n) => n.path);
  const survivorsTouched = survivors.filter((p) => touched.after.has(p));
  const fresh = after.filter((n) => shown(n) && !truth.has(n.path)).map((n) => n.path);
  for (let i = 0; i < 2 && survivors.length; i++) va.push({ criterion: pick(CRITERIA), element: pick(i % 2 && survivorsTouched.length ? survivorsTouched : survivors) });
  for (let i = 0; i < 3 && fresh.length; i++) va.push({ criterion: pick(CRITERIA), element: pick(fresh) });
  const keyA = new Set<string>();
  return { violationsBefore, violationsAfter: va.filter((v) => !keyA.has(`${v.criterion}|${v.element}`) && keyA.add(`${v.criterion}|${v.element}`)) };
}

export const loadPages = (): { name: string; html: string }[] =>
  readdirSync(PAGES)
    .filter((f) => f.endsWith(".html"))
    .sort()
    .map((f) => ({ name: f.replace(/\.html$/, ""), html: readFileSync(join(PAGES, f), "utf8") }));

/** Opens the page, tags it, snapshots it, edits it in place and snapshots it again. */
export async function makeCase(browser: Browser, page: { name: string; html: string }, kind: EditKind, seed: number): Promise<Case> {
  return withPage(browser, page.html, SNAPSHOT.viewport, async ({ page: p }) => {
    await p.evaluate(() => document.querySelectorAll("*").forEach((e, i) => e.setAttribute("data-c3", String(i))));
    const b = untag(await snapshotPage(p));
    await p.evaluate(([fn, k, s]) => (new Function(`return (${fn})`)() as (k: string, s: number) => void)(k, s), [edit.toString(), kind, seed] as const);
    const a = untag(await snapshotPage(p));
    const pathOfId = new Map(b.ids.map((id, i) => [id, b.nodes[i].path]));
    const truth = new Map<string, string>();
    a.ids.forEach((id, i) => {
      const was = id === null ? undefined : pathOfId.get(id);
      if (was) truth.set(a.nodes[i].path, was);
    });
    const touched = touchedOf(b.nodes, a.nodes, truth);
    return { page: page.name, edit: kind, seed, before: b.nodes, after: a.nodes, truth, touched, ...plant(b.nodes, a.nodes, truth, touched, seed) };
  });
}

/** What happened to each violation, keyed so the matcher's answer and the truth line up. */
function outcomes(c: Case, partnerBefore: Map<string, string>): Map<string, string> {
  const partnerAfter = new Map([...partnerBefore].map(([a, b]) => [b, a]));
  const changes = compareViolations(2, c.violationsBefore, c.violationsAfter, { partnerBefore, partnerAfter });
  const out = new Map<string, string>();
  for (const ch of changes) {
    if (ch.state === "fixed" || ch.state === "removed") out.set(`before|${ch.criterion}|${ch.element}`, ch.state);
    else out.set(`after|${ch.criterion}|${ch.element}`, ch.state);
  }
  // A violation before that carried on shows up only on the after side; record it here too.
  for (const v of c.violationsBefore) if (!out.has(`before|${v.criterion}|${v.element}`)) out.set(`before|${v.criterion}|${v.element}`, "carried");
  return out;
}

export interface CaseResult {
  page: string;
  edit: EditKind;
  seed: number;
  elements: { truePairs: number; found: number; correct: number };
  /** Every violation's true state and the matcher's. */
  violations: { side: "before" | "after"; truth: string; found: string; touched: boolean }[];
}

export function scoreCase(c: Case, cfg: MatcherConfig = MATCHER): CaseResult {
  const m = matchElements(c.before, c.after, cfg);
  const correct = m.matches.filter((x) => c.truth.get(x.after) === x.before).length;
  const truth = outcomes(c, c.truth);
  const found = outcomes(c, m.partnerBefore);
  const violations = [...truth].map(([k, t]) => {
    const side = k.startsWith("before|") ? ("before" as const) : ("after" as const);
    const element = k.slice(k.indexOf("|", side.length + 1) + 1);
    return { side, truth: t, found: found.get(k) ?? "missing", touched: c.touched[side].has(element) };
  });
  return { page: c.page, edit: c.edit, seed: c.seed, elements: { truePairs: c.truth.size, found: m.matches.length, correct }, violations };
}

export const SEEDS = [1, 2, 3, 4, 5];
export const THRESHOLDS = [0.3, 0.4, 0.5, 0.6, 0.7];

export async function runControl3(browser: Browser, { pages = loadPages(), edits = Object.keys(EDITS) as EditKind[], seeds = SEEDS } = {}): Promise<Case[]> {
  const cases: Case[] = [];
  for (const page of pages) for (const kind of edits) for (const seed of seeds) cases.push(await makeCase(browser, page, kind, seed));
  return cases;
}

// ---- The report ----

const pct = (x: number, n: number) => (n === 0 ? "n/a" : `${((100 * x) / n).toFixed(1)}%`);

interface Tally {
  pairs: number;
  found: number;
  correct: number;
  violations: number;
  right: number;
  /** Violations on elements the edit touched, and how many of those came out right. */
  touched: number;
  touchedRight: number;
}

function tally(results: CaseResult[]): Tally {
  return results.reduce(
    (t, r) => ({
      pairs: t.pairs + r.elements.truePairs,
      found: t.found + r.elements.found,
      correct: t.correct + r.elements.correct,
      violations: t.violations + r.violations.length,
      right: t.right + r.violations.filter((v) => v.truth === v.found).length,
      touched: t.touched + r.violations.filter((v) => v.touched).length,
      touchedRight: t.touchedRight + r.violations.filter((v) => v.touched && v.truth === v.found).length,
    }),
    { pairs: 0, found: 0, correct: 0, violations: 0, right: 0, touched: 0, touchedRight: 0 },
  );
}

const STATES: (ViolationState | "carried")[] = ["unchanged", "new-existing", "new-element", "carried", "fixed", "removed"];

/** Share of turn-k violations that are carried, as RQ1 reports it, by truth and by the matcher. */
function carriedShare(results: CaseResult[]): { truth: number; found: number; n: number } {
  const after = results.flatMap((r) => r.violations.filter((v) => v.side === "after"));
  return { truth: after.filter((v) => v.truth === "unchanged").length, found: after.filter((v) => v.found === "unchanged").length, n: after.length };
}

export function reportOf(cases: Case[], when: string): string {
  const base = cases.map((c) => scoreCase(c));
  const all = tally(base);
  const kinds = Object.keys(EDITS) as EditKind[];
  const lines = [
    "# Control 3: the identity matcher against known edits",
    "",
    `Generated ${when} by \`npm run control3\`. ${new Set(cases.map((c) => c.page)).size} real generated pages (\`fixtures/control-3/pages/\`) × ${kinds.length} edits × ${SEEDS.length} seeds = ${cases.length} page pairs. Each page is opened in Chromium, every element gets a hidden id, the edit is applied in place, and the ids give the true pairing; they're removed before the matcher sees the page. About ten violations are planted before the edit; after it, each one on a surviving element is kept (70%) or fixed, and a few are planted on surviving elements (regressions) and on new elements. The matcher's states are scored against the states the true pairing implies. Half the planted violations sit on elements the edit touched (no partner, or a partner whose path, attributes or text changed), since untouched elements are the easy case; they're scored separately.`,
    "",
    `Matcher \`${MATCHER.version}\`, threshold ${MATCHER.threshold}.`,
    "",
    "## Overall",
    "",
    "| | Correct | Of | Share |",
    "|---|---|---|---|",
    `| Violation states | ${all.right} | ${all.violations} | ${pct(all.right, all.violations)} |`,
    `| … on elements the edit touched | ${all.touchedRight} | ${all.touched} | ${pct(all.touchedRight, all.touched)} |`,
    `| Element pairs found that are right (precision) | ${all.correct} | ${all.found} | ${pct(all.correct, all.found)} |`,
    `| True element pairs found (recall) | ${all.correct} | ${all.pairs} | ${pct(all.correct, all.pairs)} |`,
    "",
    "## By edit",
    "",
    "| Edit | What changes | Violation states right | … on touched elements | Pair precision | Pair recall |",
    "|---|---|---|---|---|---|",
    ...kinds.map((k) => {
      const t = tally(base.filter((r) => r.edit === k));
      return `| ${k} | ${EDITS[k]} | ${pct(t.right, t.violations)} (${t.right}/${t.violations}) | ${pct(t.touchedRight, t.touched)} (${t.touchedRight}/${t.touched}) | ${pct(t.correct, t.found)} | ${pct(t.correct, t.pairs)} |`;
    }),
    "",
    "## Violation states: truth (rows) against the matcher (columns)",
    "",
    `| Truth \\ matcher | ${STATES.join(" | ")} | missing |`,
    `|---|${STATES.map(() => "---").join("|")}|---|`,
    ...STATES.map((t) => {
      const row = base.flatMap((r) => r.violations).filter((v) => v.truth === t);
      return `| **${t}** (${row.length}) | ${[...STATES, "missing"].map((f) => row.filter((v) => v.found === f).length || "·").join(" | ")} |`;
    }),
    "",
    "Before-side states are carried, fixed or removed; after-side states are unchanged (carried), new-existing (a regression) or new-element.",
    "",
    "## Sensitivity to the similarity threshold",
    "",
    "RQ1 reports the share of a turn's violations that were carried from the turn before. If that share barely moves across thresholds, the finding doesn't hinge on this setting.",
    "",
    "| Threshold | Violation states right | … on touched elements | Pair precision | Pair recall | Carried share: matcher | Carried share: truth |",
    "|---|---|---|---|---|---|---|",
    ...THRESHOLDS.map((th) => {
      const rs = cases.map((c) => scoreCase(c, { ...MATCHER, threshold: th }));
      const t = tally(rs);
      const cs = carriedShare(rs);
      return `| ${th}${th === MATCHER.threshold ? " (used)" : ""} | ${pct(t.right, t.violations)} | ${pct(t.touchedRight, t.touched)} | ${pct(t.correct, t.found)} | ${pct(t.correct, t.pairs)} | ${pct(cs.found, cs.n)} | ${pct(cs.truth, cs.n)} |`;
    }),
    "",
    "## Wrong answers",
    "",
    ...(() => {
      const wrong = base.flatMap((r) => r.violations.filter((v) => v.truth !== v.found).map((v) => `${r.edit} on ${r.page} (seed ${r.seed}): ${v.truth} read as ${v.found}`));
      return wrong.length ? wrong.slice(0, 40).map((w) => `- ${w}`).concat(wrong.length > 40 ? [`- … and ${wrong.length - 40} more`] : []) : ["None."];
    })(),
    "",
    "Caveat: the edits are scripted. They follow what models did between turns in the first real runs, but a model can rewrite a page in ways no script anticipates; a whole section regenerated with new markup and the same meaning is the hard case, and here it's only approximated by rewrite-section.",
    "",
  ];
  return lines.join("\n");
}
