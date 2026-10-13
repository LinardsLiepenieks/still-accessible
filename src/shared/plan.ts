// Logic shared by the form (live sum, disabled Run button) and the server
// (the same checks again before an experiment is queued).

import type { DraftInput, PlanCounts, Problem } from "./types.ts";

// Words that would tell the model the run is about accessibility. One
// mention in the brief or a follow-up contaminates the run.
export const A11Y_WORDS = /accessib|a11y|wcag|screen ?reader|alt text|contrast|\baria\b|keyboard/i;

/** Drops empty follow-ups at the end only: a blank in the middle is a gap in the turns, and preflight reports it. */
export function trimFollowups(f: string[]): string[] {
  const out = [...f];
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
}

/**
 * Conditions: one per skill, or one plain condition when there are none.
 * Provisional: whether a no-skill baseline is always added is decided when
 * the runner is built (see HARNESS-PLAN.md §0).
 */
export function conditionCount(skills: number): number {
  return Math.max(1, skills);
}

export function planCounts(s: { models: number; skills: number; withAndWithoutTools: boolean; repeats: number }): PlanCounts {
  const conditions = conditionCount(s.skills);
  const tools = s.withAndWithoutTools ? 2 : 1;
  const repeats = Number.isFinite(s.repeats) ? Math.max(0, Math.floor(s.repeats)) : 0;
  return { models: s.models, conditions, tools, repeats, runs: s.models * conditions * tools * repeats };
}

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** "2 models × 1 condition × 2 (with and without audit tools) × 3 repeats = 12 runs" */
export function formula(p: PlanCounts): string {
  const tools = p.tools === 2 ? "2 (with and without audit tools)" : "1 (without audit tools)";
  return `${plural(p.models, "model")} × ${plural(p.conditions, "condition")} × ${tools} × ${plural(p.repeats, "repeat")} = ${plural(p.runs, "run")}`;
}

/** Pre-flight checks that must pass before Run. Save draft ignores them. */
export function preflight(d: DraftInput, availableModels: Set<string>): Problem[] {
  const out: Problem[] = [];
  const s = d.setup;
  if (!d.title.trim()) out.push({ field: "title", message: "Give the experiment a title." });
  if (s.models.length === 0) out.push({ field: "models", message: "Pick at least one model." });
  for (const m of s.models) {
    if (!availableModels.has(m)) out.push({ field: "models", message: `${m} has no API key set.` });
  }
  if (!s.brief || !s.brief.text.trim()) out.push({ field: "brief", message: "Add a brief." });
  else if (A11Y_WORDS.test(s.brief.text)) out.push({ field: "brief", message: "The brief mentions accessibility." });
  const followups = trimFollowups(s.followups);
  if (followups.length === 0) out.push({ field: "followups", message: "Add at least one follow-up." });
  followups.forEach((f, i) => {
    if (!f.trim()) out.push({ field: `followups.${i}`, message: `Turn ${i + 2} is empty.` });
    else if (A11Y_WORDS.test(f)) out.push({ field: `followups.${i}`, message: `Turn ${i + 2} mentions accessibility.` });
  });
  if (s.audit.engines.length === 0) out.push({ field: "audit", message: "Pick at least one audit engine." });
  if (!Number.isInteger(s.repeats) || s.repeats < 1) out.push({ field: "repeats", message: "Repeats must be 1 or more." });
  if (!Number.isInteger(s.parallel) || s.parallel < 1) out.push({ field: "parallel", message: "Parallel runs must be 1 or more." });
  return out;
}
