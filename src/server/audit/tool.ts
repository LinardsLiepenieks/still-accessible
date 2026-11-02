// The audit of the "audit-tool" feedback condition: the harness sends each
// draft to axe-core and the model reads what axe finds. Only axe, as
// a developer would plug in: the measurement runs three engines and the
// semantic checks, so a page that merely satisfies the tool is not thereby
// scored clean. It is also shaped as a tool the model could call (the API
// providers' tool loops, Claude Code through mcp.ts); the pilot's model never
// called it, so the experiment runs it after every turn instead.

import { chromium, type Browser } from "playwright";
import { axeEngine } from "./axe.ts";

export interface ToolResult {
  text: string;
  isError: boolean;
  /** Violations reported to the model; null when the audit failed. */
  violations: number | null;
}

export interface AuditTool {
  name: string;
  description: string;
  /** JSON Schema of the tool's input. */
  inputSchema: { type: "object"; properties: Record<string, unknown>; required: string[] };
  run(input: unknown): Promise<ToolResult>;
  close(): Promise<void>;
}

export const AUDIT_TOOL_NAME = "audit_page";

/** What the model reads about the tool. Neutral: it says what the tool does and where it stops. */
export const AUDIT_TOOL_DESCRIPTION =
  "Audits an HTML page with axe-core, an automated accessibility checker, rendered in Chromium at 1280px wide. Pass the complete HTML document. Returns the WCAG 2.2 Level A and AA violations axe-core finds, each with its success criterion, rule, element and message. An automated checker finds only some issues: an empty result is not proof that the page is accessible.";

/** At most this many violations are listed; the rest are counted. */
const LIST_MAX = 40;

const inputOf = (input: unknown): string | null => {
  const html = (input as { html?: unknown } | null)?.html;
  return typeof html === "string" && html.trim() ? html : null;
};

export function createAuditTool({ launch = () => chromium.launch() }: { launch?: () => Promise<Browser> } = {}): AuditTool {
  let browser: Promise<Browser> | null = null;

  return {
    name: AUDIT_TOOL_NAME,
    description: AUDIT_TOOL_DESCRIPTION,
    inputSchema: {
      type: "object",
      properties: { html: { type: "string", description: "The complete HTML document to audit." } },
      required: ["html"],
    },

    async run(input) {
      const html = inputOf(input);
      if (html === null) return { text: "Pass the complete HTML document as `html`.", isError: true, violations: null };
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
