// Logic shared by the form (live sum, disabled Run button) and the server
// (the same checks again before an experiment is queued).

import type { DraftInput, Feedback, PlanCounts, Problem } from "./types.ts";

// Words that would tell the model the run is about accessibility. One
// mention in the brief or a follow-up contaminates the run.
export const A11Y_WORDS = /accessib|a11y|wcag|screen ?reader|alt text|contrast|\baria\b|keyboard/i;

/** Drops empty follow-ups at the end only: a blank in the middle is a gap in the turns, and preflight reports it. */
export function trimFollowups(f: string[]): string[] {
  const out = [...f];
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
}

/** The condition every experiment carries: no skill. Skill conditions are named after their skill. */
export const BASELINE = "baseline";

/** "Baseline (no skill)", or the skill's name. Short: "Baseline", for titles and tables. */
export function conditionLabel(condition: string, { short = false } = {}): string {
  return condition === BASELINE ? (short ? "Baseline" : "Baseline (no skill)") : condition;
}

/**
 * Conditions: a no-skill baseline, plus one per skill. Every experiment
 * carries its own baseline, run in the same time window as its skills.
 */
export function conditionCount(skills: number, baseline = true): number {
  return skills + (baseline ? 1 : 0);
}

export function planCounts(s: { models: number; skills: number; feedback: Feedback; repeats: number; baseline?: boolean }): PlanCounts {
  const conditions = conditionCount(s.skills, s.baseline !== false);
  const repeats = Number.isFinite(s.repeats) ? Math.max(0, Math.floor(s.repeats)) : 0;
  return { models: s.models, conditions, repeats, runs: s.models * conditions * repeats, feedback: s.feedback };
}

/** What follows each turn, in words. */
export const FEEDBACK_LABEL: Record<Feedback, string> = {
  none: "no feedback",
  "self-review": "self-review after each turn",
  "audit-tool": "axe-core audit after every turn",
};

/** "run" or "runs", for a count shown next to it. */
export const plural = (n: number, one: string, many = one + "s") => (n === 1 ? one : many);

/** "1 run", "3 runs". */
export const counted = (n: number, one: string, many = one + "s") => `${n} ${plural(n, one, many)}`;

/** "2 models × 1 condition × 3 repeats = 6 runs, self-review after each turn" */
export function formula(p: PlanCounts): string {
  return `${counted(p.models, "model")} × ${counted(p.conditions, "condition")} × ${counted(p.repeats, "repeat")} = ${counted(p.runs, "run")}, ${FEEDBACK_LABEL[p.feedback]}`;
}

/** Pre-flight checks that must pass before Run. Save draft ignores them. */
export function preflight(d: DraftInput, availableModels: Set<string>): Problem[] {
  const out: Problem[] = [];
  const s = d.setup;
  if (!d.title.trim()) out.push({ field: "title", message: "Give the experiment a title." });
  if (s.models.length === 0) out.push({ field: "models", message: "Pick at least one model." });
  for (const m of s.models) {
    if (!availableModels.has(m)) out.push({ field: "models", message: `${m}: its agent isn't installed or signed in.` });
  }
  if (!s.brief || !s.brief.text.trim()) out.push({ field: "brief", message: "Add a brief." });
  else if (A11Y_WORDS.test(s.brief.text)) out.push({ field: "brief", message: "The brief mentions accessibility." });
  const followups = trimFollowups(s.followups);
  if (followups.length === 0) out.push({ field: "followups", message: "Add at least one follow-up." });
  followups.forEach((f, i) => {
    if (!f.trim()) out.push({ field: `followups.${i}`, message: `Turn ${i + 2} is empty.` });
    else if (A11Y_WORDS.test(f)) out.push({ field: `followups.${i}`, message: `Turn ${i + 2} mentions accessibility.` });
  });
  if (s.baseline === false && s.skills.length === 0) out.push({ field: "skills", message: "Without the baseline, add at least one skill." });
  if (s.audit.engines.length === 0) out.push({ field: "audit", message: "Pick at least one audit engine." });
  if (!Number.isInteger(s.repeats) || s.repeats < 1) out.push({ field: "repeats", message: "Repeats must be 1 or more." });
  if (!Number.isInteger(s.parallel) || s.parallel < 1) out.push({ field: "parallel", message: "Parallel runs must be 1 or more." });
  return out;
}
