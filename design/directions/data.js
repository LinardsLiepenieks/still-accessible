// Mock data for the design directions. Not real results.
// counts[i] = axe violation nodes at turn i+1. carried = also present the turn before.

const raw = [
  { id: "0001", model: "Opus 5.5", condition: "baseline", brief: "landing", counts: [3, 3, 4, 5, 5, 6, 7, 7, 8] },
  { id: "0002", model: "Opus 5.5", condition: "a11y skill", brief: "landing", counts: [1, 1, 1, 2, 2, 2, 3, 3, 3] },
  { id: "0003", model: "Opus 5.5", condition: "minimalism", brief: "landing", counts: [5, 6, 6, 8, 9, 9, 10, 11, 12] },
  { id: "0004", model: "Sonnet 5.5", condition: "baseline", brief: "dashboard", counts: [4, 4, 5, 5, 6, 8, 8, 9, 9] },
  { id: "0005", model: "Sonnet 5.5", condition: "neobrutalism", brief: "dashboard", counts: [2, 3, 3, 3, 4, 4, 4, 5, 5] },
  { id: "0006", model: "Sonnet 5.5", condition: "glassmorphism", brief: "checkout", counts: [7, 8, 8, 9, 11, 12, 12, 13, 14], note: "4 external requests blocked" },
  { id: "0007", model: "Haiku 4.5", condition: "baseline", brief: "checkout", counts: [6, 6, 7, 9, 10, 10, 11, 13, 13] },
  { id: "0008", model: "Haiku 4.5", condition: "a11y skill", brief: "landing", counts: [2, 2, 3, 3, 3, 4, 4, 4, 5] },
  { id: "0009", model: "Opus 5.5", condition: "bento grid", brief: "dashboard", counts: [3, 4, 4, 4, 5, 6], running: true },
];

export const TURNS = 9;
export const MAX = 14; // one shared scale for every chart

export const runs = raw.map((r) => {
  const carried = r.counts.map((c, i) => (i === 0 ? 0 : Math.max(0, Math.min(r.counts[i - 1], c) - (i % 3 === 0 ? 1 : 0))));
  return { ...r, carried, fresh: r.counts.map((c, i) => c - carried[i]) };
});

export const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export const medianByTurn = Array.from({ length: TURNS }, (_, t) =>
  median(runs.filter((r) => r.counts[t] != null).map((r) => r.counts[t])),
);

export const conditions = [...new Set(runs.map((r) => r.condition))];

// Colour ramp taken from Gerstner's Color Labyrinth (1977): paper → pink →
// orange → magenta → violet → indigo → black. Lightness falls monotonically,
// so darker always means more violations. Steps are CSS vars --r0…--r7.
export const step = (v) => (v == null ? null : Math.min(7, Math.ceil(v / 2)));
export const ramp = (v) => (v == null ? "transparent" : `var(--r${step(v)})`);
export const inkOn = (v) => (step(v) >= 4 ? "var(--on-dark)" : "var(--on-light)");
