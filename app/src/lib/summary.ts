import type { ExperimentSummary } from "../../../src/shared/types.ts";

/** The grey line under an experiment's name. */
export function statusText(e: ExperimentSummary): string {
  switch (e.status) {
    case "draft":
      return "draft";
    case "queued":
      return `queued · ${e.plan.runs} runs`;
    case "running":
      return `${e.runCount} of ${e.plan.runs} runs`;
    case "done":
      return `${e.runCount} runs`;
  }
}
