// Violation identity: which element of turn k is the same element as one of
// turn k−1, and so which of turn k's violations were carried forward and which
// are new. Design and sources: Thesis/VIOLATION-IDENTITY.md.
//
// Elements are matched in three passes over the two page snapshots:
//   1. identical subtrees, largest first, by a fingerprint of tag, attributes,
//      own text and children (XyDiff, Cobéna et al. 2002; GumTree's top-down
//      pass, Falleri et al. 2014). Ambiguous groups (three identical cards
//      before, two after) are left to the later passes;
//   2. containers whose contents mostly matched (GumTree's bottom-up pass,
//      Dice ≥ 0.5);
//   3. the rest by Similo's similarity (Nass et al. 2023), choosing the
//      one-to-one pairing with the highest total score (Hungarian algorithm,
//      as in Li & Yang's StaticTracker and Design2Code), pairs under the
//      threshold left unmatched.
// Violations are then compared in SARIF's terms, with new and absent split
// by cause. Pure: the worker feeds it snapshots and audits.

import { createHash } from "node:crypto";
import type { DomNode, ElementMatch, ViolationChange } from "../../shared/types.ts";

export const MATCHER = {
  version: "2",
  /** Similo's weights (Nass et al. 2023, Table 1): 1.5 for the parameters it found stable, 0.5 for the rest. */
  weights: { tag: 1.5, id: 1.5, name: 1.5, visibleText: 1.5, neighbourText: 1.5, isButton: 0.5, class: 0.5, href: 0.5, alt: 0.5, xpath: 0.5, idXpath: 0.5, location: 0.5, area: 0.5, shape: 0.5 },
  /** Pairs scoring under this share of their possible score stay unmatched. Similo has none; 0.5 is Design2Code's cut-off. Varied in Control 3. */
  threshold: 0.5,
  /** GumTree's minDice: a container matches when at least this much of its contents did. */
  containerDice: 0.5,
  /** Similo: location scores 1 at the same point, 0 at this many pixels apart. */
  locationPx: 100,
  /** How near another element's text must be to count as a neighbour (Similo's "neighbor texts"; the distance is the harness's). */
  neighbourPx: 50,
  /** Texts and paths are compared on at most this many characters. */
  maxChars: 100,
};

export type MatcherConfig = typeof MATCHER;

// ---- Pass 1: fingerprints of whole subtrees ----

interface Tree {
  nodes: DomNode[];
  children: number[][];
  /** Descendants plus itself. Nodes are in document order, so node i's subtree is i … i + size − 1. */
  size: number[];
  hash: string[];
}

function treeOf(nodes: DomNode[]): Tree {
  const children = nodes.map(() => [] as number[]);
  nodes.forEach((n, i) => n.parent >= 0 && children[n.parent].push(i));
  const size = nodes.map(() => 1);
  const hash = nodes.map(() => "");
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    for (const c of children[i]) size[i] += size[c];
    const own = JSON.stringify([n.tag, n.attrs, n.text, children[i].map((c) => hash[c])]);
    hash[i] = createHash("sha1").update(own).digest("hex");
  }
  return { nodes, children, size, hash };
}

/** The matching: after index → before index, and how. */
interface Matching {
  toBefore: Map<number, { before: number; how: ElementMatch["how"]; score: number }>;
  toAfter: Map<number, number>;
}

function pair(m: Matching, b: number, a: number, how: ElementMatch["how"], score = 1): void {
  m.toBefore.set(a, { before: b, how, score });
  m.toAfter.set(b, a);
}

function matchIdentical(before: Tree, after: Tree, m: Matching): void {
  const groups = new Map<string, { b: number[]; a: number[]; size: number }>();
  const add = (t: Tree, side: "b" | "a") =>
    t.hash.forEach((h, i) => {
      const g = groups.get(h) ?? { b: [], a: [], size: t.size[i] };
      g[side].push(i);
      groups.set(h, g);
    });
  add(before, "b");
  add(after, "a");
  for (const g of [...groups.values()].sort((x, y) => y.size - x.size)) {
    const b = g.b.filter((i) => !m.toAfter.has(i));
    const a = g.a.filter((i) => !m.toBefore.has(i));
    // Same number on both sides: pair in order. Otherwise it's ambiguous which one went; later passes decide.
    if (b.length === 0 || b.length !== a.length) continue;
    b.forEach((bi, k) => {
      for (let d = 0; d < g.size; d++) pair(m, bi + d, a[k] + d, "identical");
    });
  }
}

// ---- Pass 2: containers whose contents matched ----

function matchContainers(before: Tree, after: Tree, m: Matching, minDice: number): void {
  for (let a = after.nodes.length - 1; a >= 0; a--) {
    if (m.toBefore.has(a) || after.size[a] === 1) continue;
    const votes = new Map<number, number>();
    for (let d = a + 1; d < a + after.size[a]; d++) {
      const p = m.toBefore.get(d);
      if (!p) continue;
      for (let up = before.nodes[p.before].parent; up >= 0; up = before.nodes[up].parent) votes.set(up, (votes.get(up) ?? 0) + 1);
    }
    let best = -1;
    let bestDice = minDice;
    for (const [b, common] of votes) {
      if (m.toAfter.has(b) || before.nodes[b].tag !== after.nodes[a].tag) continue;
      const dice = (2 * common) / (before.size[b] - 1 + after.size[a] - 1);
      if (dice >= bestDice && (dice > bestDice || best === -1)) [best, bestDice] = [b, dice];
    }
    if (best >= 0) pair(m, best, a, "container");
  }
}

// ---- Pass 3: Similo similarity and the best one-to-one pairing ----

interface Features {
  tag: string;
  id: string;
  name: string;
  visibleText: string;
  neighbourText: Set<string>;
  isButton: string;
  class: string;
  href: string;
  alt: string;
  xpath: string;
  idXpath: string;
  box: DomNode["box"];
}

const attr = (n: DomNode, name: string) => n.attrs.find(([k]) => k === name)?.[1] ?? "";
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function featuresOf(tree: Tree, cfg: MatcherConfig): Features[] {
  const { nodes } = tree;
  const ancestorOf = (x: number, y: number) => x < y && y < x + tree.size[x];
  const near = (p: NonNullable<DomNode["box"]>, q: NonNullable<DomNode["box"]>) =>
    q.x < p.x + p.w + cfg.neighbourPx && p.x - cfg.neighbourPx < q.x + q.w && q.y < p.y + p.h + cfg.neighbourPx && p.y - cfg.neighbourPx < q.y + q.h;
  const texts = nodes.map((n, i) => ({ i, box: n.box, words: words(n.text) })).filter((t) => t.box && t.words.length > 0);
  return nodes.map((n, i) => {
    const neighbourText = new Set<string>();
    if (n.box) for (const t of texts) if (t.i !== i && !ancestorOf(i, t.i) && !ancestorOf(t.i, i) && near(n.box, t.box!)) t.words.forEach((w) => neighbourText.add(w));
    // Similo's ID-relative XPath: the path from the nearest ancestor with an id.
    let idXpath = n.path;
    const steps = n.path.split(" > ");
    for (let up = i, depth = steps.length - 1; up >= 0; up = nodes[up].parent, depth--) {
      const id = attr(nodes[up], "id");
      if (id) {
        idXpath = [`#${id}`, ...steps.slice(depth + 1)].join(" > ");
        break;
      }
    }
    const type = attr(n, "type");
    const cls = attr(n, "class");
    // Similo's IsButton: from tag, type and class.
    const isButton = n.tag === "button" || (n.tag === "input" && ["button", "submit", "reset"].includes(type)) || attr(n, "role") === "button" || /\bbtn\b|button/i.test(cls);
    // Visible text is rendered text, so CSS text-transform changes its case; compared without case.
    return { tag: n.tag, id: attr(n, "id"), name: attr(n, "name"), visibleText: n.visibleText.toLowerCase(), neighbourText, isButton: String(isButton), class: cls, href: attr(n, "href"), alt: attr(n, "alt"), xpath: n.path, idXpath, box: n.box };
  });
}

/** 1 − normalised Levenshtein distance. */
export function stringSimilarity(x: string, y: string, maxChars: number): number {
  if (x === y) return 1;
  const s = x.slice(0, maxChars);
  const t = y.slice(0, maxChars);
  if (s === t) return 1;
  let prev = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const cur = [i];
    for (let j = 1; j <= t.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[t.length] / Math.max(s.length, t.length);
}

/**
 * Similo's score of two elements, as a share (0–1) of what they could score.
 * A parameter neither element has (no id on either, no box) is left out
 * rather than counted as agreement; that's the harness's normalisation.
 */
export function similarity(p: Features, q: Features, cfg: MatcherConfig): number {
  const w = cfg.weights;
  let got = 0;
  let possible = 0;
  const add = (weight: number, score: number | null) => {
    if (score === null) return;
    got += weight * score;
    possible += weight;
  };
  const equal = (x: string, y: string) => (x === "" && y === "" ? null : x === y ? 1 : 0);
  const levenshtein = (x: string, y: string) => (x === "" && y === "" ? null : stringSimilarity(x, y, cfg.maxChars));
  add(w.tag, p.tag === q.tag ? 1 : 0);
  add(w.id, equal(p.id, q.id));
  add(w.name, equal(p.name, q.name));
  add(w.isButton, p.isButton === q.isButton ? 1 : 0);
  add(w.visibleText, levenshtein(p.visibleText, q.visibleText));
  add(w.class, levenshtein(p.class, q.class));
  add(w.href, levenshtein(p.href, q.href));
  add(w.alt, levenshtein(p.alt, q.alt));
  add(w.xpath, levenshtein(p.xpath, q.xpath));
  add(w.idXpath, levenshtein(p.idXpath, q.idXpath));
  if (p.neighbourText.size || q.neighbourText.size) {
    let common = 0;
    for (const x of p.neighbourText) if (q.neighbourText.has(x)) common++;
    add(w.neighbourText, common / Math.max(p.neighbourText.size, q.neighbourText.size));
  }
  if (p.box && q.box) {
    add(w.location, Math.max(0, 1 - Math.hypot(p.box.x - q.box.x, p.box.y - q.box.y) / cfg.locationPx));
    const ratio = (x: number, y: number) => (x === y ? 1 : Math.min(x, y) / Math.max(x, y));
    add(w.area, ratio(p.box.w * p.box.h, q.box.w * q.box.h));
    add(w.shape, p.box.h && q.box.h ? ratio(p.box.w / p.box.h, q.box.w / q.box.h) : null);
  }
  return possible ? got / possible : 0;
}

/**
 * The assignment of rows to columns with the highest total score
 * (Hungarian algorithm, O(n²m), for n ≤ m). Returns each row's column.
 */
export function bestAssignment(score: number[][]): number[] {
  const n = score.length;
  const m = n ? score[0].length : 0;
  if (n === 0) return [];
  if (n > m) {
    const cols = bestAssignment(score[0].map((_, j) => score.map((row) => row[j])));
    const rows = Array(n).fill(-1);
    cols.forEach((i, j) => i >= 0 && (rows[i] = j));
    return rows;
  }
  // Minimises cost = −score; 1-based with potentials u, v (the e-maxx formulation).
  const u = Array(n + 1).fill(0);
  const v = Array(m + 1).fill(0);
  const p = Array(m + 1).fill(0);
  const way = Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = Array(m + 1).fill(Infinity);
    const used = Array(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = -score[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) [minv[j], way[j]] = [cur, j0];
        if (minv[j] < delta) [delta, j1] = [minv[j], j];
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const rows = Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j]) rows[p[j] - 1] = j - 1;
  return rows;
}

function matchSimilar(before: Tree, after: Tree, m: Matching, cfg: MatcherConfig): void {
  const b = before.nodes.map((_, i) => i).filter((i) => !m.toAfter.has(i));
  const a = after.nodes.map((_, i) => i).filter((i) => !m.toBefore.has(i));
  if (b.length === 0 || a.length === 0) return;
  const fb = featuresOf(before, cfg);
  const fa = featuresOf(after, cfg);
  const score = b.map((bi) => a.map((ai) => similarity(fb[bi], fa[ai], cfg)));
  bestAssignment(score).forEach((j, row) => {
    if (j >= 0 && score[row][j] >= cfg.threshold) pair(m, b[row], a[j], "similar", Math.round(score[row][j] * 1000) / 1000);
  });
}

export interface ElementMatching {
  /** after path → before path */
  partnerBefore: Map<string, string>;
  /** before path → after path */
  partnerAfter: Map<string, string>;
  matches: ElementMatch[];
  elements: { before: number; after: number; identical: number; matched: number };
}

/** Matches the elements of two snapshots of consecutive turns. */
export function matchElements(beforeNodes: DomNode[], afterNodes: DomNode[], cfg: MatcherConfig = MATCHER): ElementMatching {
  const before = treeOf(beforeNodes);
  const after = treeOf(afterNodes);
  const m: Matching = { toBefore: new Map(), toAfter: new Map() };
  matchIdentical(before, after, m);
  const identical = m.toBefore.size;
  matchContainers(before, after, m, cfg.containerDice);
  matchSimilar(before, after, m, cfg);
  const matches = [...m.toBefore.entries()]
    .sort((x, y) => x[0] - y[0])
    .map(([a, p]): ElementMatch => ({ before: beforeNodes[p.before].path, after: afterNodes[a].path, how: p.how, score: p.score }));
  return {
    partnerBefore: new Map(matches.map((x) => [x.after, x.before])),
    partnerAfter: new Map(matches.map((x) => [x.before, x.after])),
    matches,
    elements: { before: beforeNodes.length, after: afterNodes.length, identical, matched: matches.length },
  };
}

// ---- Violations: carried, new or gone ----

export interface Violation {
  criterion: string;
  element: string;
}

const key = (v: Violation) => `${v.criterion}|${v.element}`;

/**
 * Turn k's violations against turn k−1's. `sinceBefore` gives, for each of
 * turn k−1's violations, the turn it first appeared in (from turn k−1's own
 * comparison); missing means turn k−1 is where it started.
 */
export function compareViolations(
  turn: number,
  before: Violation[],
  after: Violation[],
  matching: Pick<ElementMatching, "partnerBefore" | "partnerAfter"> & { matches?: ElementMatch[] },
  sinceBefore: Map<string, number> = new Map(),
): ViolationChange[] {
  const beforeKeys = new Set(before.map(key));
  const afterKeys = new Set(after.map(key));
  // How each of this turn's elements was matched: "identical" means its markup came through untouched.
  const how = new Map((matching.matches ?? []).map((m) => [m.after, m.how]));
  const howOf = (afterElement: string | null) => (afterElement === null ? null : (how.get(afterElement) ?? null));
  const out: ViolationChange[] = [];
  for (const v of after) {
    const matched = matching.partnerBefore.get(v.element) ?? null;
    const matchedHow = howOf(matched === null ? null : v.element);
    if (matched === null) out.push({ state: "new-element", criterion: v.criterion, element: v.element, matched, matchedHow, since: turn });
    else if (beforeKeys.has(key({ criterion: v.criterion, element: matched }))) {
      const since = sinceBefore.get(key({ criterion: v.criterion, element: matched })) ?? turn - 1;
      out.push({ state: "unchanged", criterion: v.criterion, element: v.element, matched, matchedHow, since });
    } else out.push({ state: "new-existing", criterion: v.criterion, element: v.element, matched, matchedHow, since: turn });
  }
  for (const v of before) {
    const matched = matching.partnerAfter.get(v.element) ?? null;
    const since = sinceBefore.get(key(v)) ?? turn - 1;
    if (matched === null) out.push({ state: "removed", criterion: v.criterion, element: v.element, matched, matchedHow: null, since });
    else if (!afterKeys.has(key({ criterion: v.criterion, element: matched }))) out.push({ state: "fixed", criterion: v.criterion, element: v.element, matched, matchedHow: howOf(matched), since });
  }
  return out;
}
