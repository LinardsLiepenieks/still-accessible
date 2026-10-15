// What every engine's normaliser shares: how a result becomes a finding kind,
// and how markup is shortened for storage.

import type { Finding } from "../../shared/types.ts";
import { inScope } from "../../shared/wcag.ts";

/**
 * A failure counts only on a WCAG 2.2 A/AA criterion; on another criterion
 * it's kept as out of scope, and without one it's best practice. Results the
 * engine couldn't decide are review, whatever their criterion.
 */
export function kindOf(criterion: string | null, outcome: "fail" | "review" | "advice"): Finding["kind"] {
  if (outcome === "review") return "review";
  if (outcome === "advice" || criterion === null) return "best-practice";
  return inScope(criterion) ? "violation" : "out-of-scope";
}

export const shortHtml = (html: string) => (html.length > 300 ? html.slice(0, 300) + "…" : html);
