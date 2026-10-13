// The drift colour scale: neutral = no change since turn 1, vermilion = more
// violations, bluish green = fewer. Steps at 1/3/5/7 violations.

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
