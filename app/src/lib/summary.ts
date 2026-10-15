import { counted } from "../../../src/shared/plan.ts";
import type { ExperimentSummary } from "../../../src/shared/types.ts";

/** The grey line under an experiment's name. */
export function statusText(e: ExperimentSummary): string {
  switch (e.status) {
    case "draft":
      return "draft";
    case "queued":
      return `queued · ${counted(e.plan.runs, "run")}`;
    case "running":
      return `${e.runCount} of ${counted(e.plan.runs, "run")}`;
    case "done":
      return e.failedCount ? `${counted(e.runCount, "run")} · ${e.failedCount} failed` : counted(e.runCount, "run");
  }
}
