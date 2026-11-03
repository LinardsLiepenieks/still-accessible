// Edit or rewrite: how much of the previous turn's page survives into this
// one. An agent can change a few lines or write the whole file again
// (Thesis §2.1), and a violation carried across the two means different
// things. The agents' own tool names don't settle it: Claude Code edits with
// Edit, Write or a shell command, Codex reports every change as "edit". So
// the page text decides, the way git does: `git diff -B` treats a file as
// rewritten when less than 40% of it remains (its default break score, 60%).

export const EDIT_MODE = {
  version: "1",
  /** Under this share of the previous page's lines kept, the turn is a rewrite (git diff -B's default). */
  rewriteBelow: 0.4,
};

/** Non-empty lines, trimmed, so re-indentation alone doesn't count as change. */
const linesOf = (html: string) =>
  html
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** Length of the longest common subsequence of two line lists. */
function lcs(a: string[], b: string[]): number {
  // Lines as small integers, so the inner loop compares numbers.
  const ids = new Map<string, number>();
  const id = (s: string) => ids.get(s) ?? (ids.set(s, ids.size), ids.size - 1);
  const x = a.map(id);
  const y = b.map(id);
  let prev = new Uint32Array(y.length + 1);
  let cur = new Uint32Array(y.length + 1);
  for (let i = 1; i <= x.length; i++) {
    for (let j = 1; j <= y.length; j++) cur[j] = x[i - 1] === y[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    [prev, cur] = [cur, prev];
  }
  return prev[y.length];
}

export interface PageChange {
  /** Share of the previous page's lines still present, in order, in this one (0–1). */
  retained: number;
  linesBefore: number;
  linesAfter: number;
  mode: "edit" | "rewrite";
}

export function pageChange(before: string, after: string): PageChange {
  const a = linesOf(before);
  const b = linesOf(after);
  const retained = a.length === 0 ? 1 : lcs(a, b) / a.length;
  return { retained, linesBefore: a.length, linesAfter: b.length, mode: retained < EDIT_MODE.rewriteBelow ? "rewrite" : "edit" };
}
