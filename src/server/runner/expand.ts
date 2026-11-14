// An experiment's setup → its runs, in the order they start.

import { BASELINE } from "../../shared/plan.ts";
import type { RunSummary, Setup } from "../../shared/types.ts";

/**
 * models × (baseline, unless switched off, + one per skill) × repeats, interleaved: repeat 1 of
 * every cell, then repeat 2, and so on, so a stop part-way still leaves a
 * balanced sample and drift at a provider over the day spreads evenly.
 */
export function expandRuns(setup: Setup, turnsTotal: number): RunSummary[] {
  const conditions = [...(setup.baseline === false ? [] : [BASELINE]), ...setup.skills.map((k) => k.name)];
  const runs: RunSummary[] = [];
  for (let repeat = 1; repeat <= setup.repeats; repeat++) {
    for (const condition of conditions) {
      for (const model of setup.models) {
        runs.push({
          id: `${model}__${condition}__r${repeat}`,
          model,
          condition,
          repeat,
          order: runs.length + 1,
          status: "pending",
          turnsDone: 0,
          turnsTotal,
          ended: null,
          error: null,
        });
      }
    }
  }
  return runs;
}
