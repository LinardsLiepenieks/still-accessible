// A turn's counted violations as the Turn view shows them: one numbered row
// per criterion × element, with how it compares with the turn before and what
// happens to it in the turn after. The list under the page and the marks on
// the page share these numbers.

import type { EngineAudit, EngineId, TurnAudit, ViolationChange } from "../../../src/shared/types.ts";

export interface ViolationRow {
  /** 1, 2, 3… in list order; the mark on the page carries the same number. */
  n: number;
  criterion: string;
  element: string;
  html: string;
  messages: string[];
  rules: string[];
  engines: EngineId[];
  /** Compared with the turn before; undefined for turn 1 or until compared. */
  change?: ViolationChange;
  /** Fixed or removed in the turn after; undefined if it's still there or not compared yet. */
  goes?: ViolationChange;
}

/** One row per criterion × element, with every engine and rule that found it, ordered by criterion. */
export function violationRows(audit: TurnAudit, next?: TurnAudit): ViolationRow[] {
  const rows = new Map<string, Omit<ViolationRow, "n">>();
  for (const f of audit.engines.filter((a: EngineAudit) => a.status === "ok").flatMap((a) => a.findings)) {
    if (f.kind !== "violation" || f.criterion === null) continue;
    const key = `${f.criterion}|${f.element}`;
    const row = rows.get(key) ?? { criterion: f.criterion, element: f.element, html: f.html, messages: [], rules: [], engines: [] };
    if (!row.rules.includes(f.rule)) row.rules.push(f.rule);
    if (!row.engines.includes(f.engine)) row.engines.push(f.engine);
    if (!row.messages.includes(f.message)) row.messages.push(f.message);
    rows.set(key, row);
  }
  const here = audit.identity?.status === "ok" ? audit.identity.violations : [];
  const after = next?.identity?.status === "ok" ? next.identity.violations : [];
  const change = new Map(here.filter((c) => c.state !== "fixed" && c.state !== "removed").map((c) => [`${c.criterion}|${c.element}`, c]));
  const goes = new Map(after.filter((c) => c.state === "fixed" || c.state === "removed").map((c) => [`${c.criterion}|${c.element}`, c]));
  const num = (c: string) => c.split(".").map(Number);
  return [...rows.entries()]
    .sort(([, a], [, b]) => {
      const [x, y] = [num(a.criterion), num(b.criterion)];
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || a.element.localeCompare(b.element);
    })
    .map(([key, r], i) => ({ ...r, n: i + 1, change: change.get(key), goes: goes.get(key) }));
}

/** What a violation is compared with the turn before, or what happens to it after. */
export function stateLabel(c: ViolationChange): string {
  if (c.state === "unchanged") return `carried from turn ${c.since}`;
  if (c.state === "new-element") return "new, on a new element";
  if (c.state === "new-existing") return "new, on an element that was there";
  return c.state === "fixed" ? "fixed" : "gone with its element";
}

/** How a row is marked on the page. */
export type MarkKind = "new" | "regression" | "carried" | "fixed-next" | "removed-next" | "plain";

export function markKind(r: ViolationRow): MarkKind {
  if (r.goes) return r.goes.state === "fixed" ? "fixed-next" : "removed-next";
  if (!r.change) return "plain";
  if (r.change.state === "unchanged") return "carried";
  return r.change.state === "new-existing" ? "regression" : "new";
}

/** A row's mark on the page, when the page snapshot has its box. Elements as big as the page (html, body) stay list-only. */
export function marksOf(rows: ViolationRow[], audit: TurnAudit) {
  const layout = audit.layout;
  if (!layout) return [];
  return rows.flatMap((r) => {
    const box = layout.boxes[r.element];
    if (!box || box.h > layout.height * 0.8) return [];
    const what = r.goes ? `${r.goes.state === "fixed" ? "fixed" : "gone with its element"} in turn ${audit.turn + 1}` : r.change ? stateLabel(r.change) : "violation";
    return [{ n: r.n, kind: markKind(r), box, title: `${r.criterion} · ${what}`, lines: [r.messages[0], r.element, `${r.rules.join(", ")}`], href: `#v-${audit.turn}-${r.n}` }];
  });
}
