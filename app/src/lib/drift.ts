// The drift colour scale: neutral = no change since turn 1, vermilion = more
// violations, bluish green = fewer. Steps at 1/3/5/7 violations.

import type { RunSummary } from "../../../src/shared/types.ts";

export const PAL = {
  neutral: "#e6e4dd",
  worse: ["#fde1d5", "#f9b59b", "#bb4c22", "#872d08"],
  better: ["#d5ecdf", "#9bd0b4", "#13875a", "#035a3a"],
};

const STEPS = [1, 3, 5, 7];

export function driftStep(x: number): number {
  const a = Math.abs(x);
  let k = 0;
  STEPS.forEach((t, i) => {
    if (a >= t) k = i + 1;
  });
  return x < 0 ? -k : k;
}

export function stepBg(k: number): string {
  return k === 0 ? PAL.neutral : k > 0 ? PAL.worse[k - 1] : PAL.better[-k - 1];
}

/** Steps 3 and 4 are dark enough to need white text; all pairs are at least 4.5:1. */
export function stepFg(k: number): string {
  return Math.abs(k) >= 3 ? "#ffffff" : "#1b1d20";
}

export const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

/** "+2", "−1", "=": a change, as cells and Net show it. */
export const sign = (d: number) => (d > 0 ? `+${fmt(d)}` : d < 0 ? `−${fmt(Math.abs(d))}` : "=");

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * A row's violation count per turn (index 0 = turn 1): one run's own counts,
 * or for a group the median over its finished runs. null where there's no
 * number yet; "error" where a single run's audit failed.
 */
export function turnValues(runs: RunSummary[], turns: number): (number | "error" | null)[] {
  if (runs.length === 1) return Array.from({ length: turns }, (_, i) => runs[0].audit?.[i] ?? null);
  const finished = runs.filter((r) => r.status === "done" || r.status === "failed");
  return Array.from({ length: turns }, (_, i) => median(finished.flatMap((r) => (typeof r.audit?.[i] === "number" ? [r.audit[i] as number] : []))));
}

/** Change from the first to the last turn with a number, or null with fewer than two. */
export function netOf(values: (number | "error" | null)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === "number");
  return nums.length < 2 ? null : nums[nums.length - 1] - nums[0];
}

/** How one turn's cell reads: colour = drift since turn 1, label = turn 1's count, then the change from the turn before. */
export function cellLook(values: (number | "error" | null)[], i: number): { bg: string; fg: string; label: string } | null {
  const v = values[i];
  if (typeof v !== "number") return null;
  const first = values.find((x): x is number => typeof x === "number") ?? v;
  const prev = i > 0 ? values[i - 1] : null;
  const k = driftStep(v - first);
  return { bg: stepBg(k), fg: stepFg(k), label: typeof prev === "number" ? sign(v - prev) : fmt(v) };
}
