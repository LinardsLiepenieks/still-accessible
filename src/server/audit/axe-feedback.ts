// The audit of the "audit-tool" feedback condition: the harness sends each
// draft to axe-core and the agent reads what axe finds. Only axe, as a
// developer would plug in: the measurement runs three engines and the
// semantic checks, so a page that merely satisfies axe is not thereby scored
// clean.

import { chromium, type Browser } from "playwright";
import { axeEngine } from "./axe.ts";

export interface AxeFeedback {
  /** What the agent is sent. */
  text: string;
  isError: boolean;
  /** Violations listed; null when the audit failed. */
  violations: number | null;
}

export interface AxeAuditor {
  audit(html: string): Promise<AxeFeedback>;
  close(): Promise<void>;
}

/** At most this many violations are listed; the rest are counted. */
const LIST_MAX = 40;

export function createAxeAuditor({ launch = () => chromium.launch() }: { launch?: () => Promise<Browser> } = {}): AxeAuditor {
  let browser: Promise<Browser> | null = null;

  return {
    async audit(html) {
      try {
        const b = await (browser ??= launch());
        const { findings } = await axeEngine.run!(b, html);
        const violations = findings.filter((f) => f.kind === "violation");
        if (violations.length === 0) return { text: "axe-core found no WCAG 2.2 A/AA violations.", isError: false, violations: 0 };
        const lines = violations.slice(0, LIST_MAX).map((f, i) => `${i + 1}. ${f.criterion} ${f.rule} on ${f.element} (${f.html}): ${f.message.replace(/\s+/g, " ")}`);
        const more = violations.length > LIST_MAX ? [`… and ${violations.length - LIST_MAX} more.`] : [];
        const head = `axe-core found ${violations.length} WCAG 2.2 A/AA ${violations.length === 1 ? "violation" : "violations"}:`;
        return { text: [head, ...lines, ...more].join("\n"), isError: false, violations: violations.length };
      } catch (err) {
        return { text: `The audit failed: ${err instanceof Error ? err.message : String(err)}`, isError: true, violations: null };
      }
    },

    async close() {
      if (browser) await (await browser).close().catch(() => {});
      browser = null;
    },
  };
}
