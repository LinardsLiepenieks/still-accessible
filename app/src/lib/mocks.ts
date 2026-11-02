// Mock data for stories only. Never imported by pages.

import type { EngineAudit, ExperimentSummary, ProviderInfo, RunRecord, RunSummary, TurnAudit } from "../../../src/shared/types.ts";

const t = "2026-10-13T09:00:00.000Z";

const run = (over: Partial<RunSummary>): RunSummary => ({
  id: "claude-code-haiku-5-5__baseline__r1",
  model: "claude-code-haiku-5-5",
  condition: "baseline",
  repeat: 1,
  order: 1,
  status: "done",
  turnsDone: 3,
  turnsTotal: 3,
  ended: "complete",
  error: null,
  ...over,
});

export const MOCK_RUNS: RunSummary[] = [
  run({ audit: [4, 6, 3] }),
  run({ id: "claude-code-sonnet-5-5__baseline__r1", model: "claude-code-sonnet-5-5", order: 2, status: "running", turnsDone: 1, ended: null }),
  run({ id: "claude-code-haiku-5-5__minimal__r1", condition: "minimal", order: 3, status: "done", turnsDone: 1, ended: "no_html" }),
  run({ id: "claude-code-sonnet-5-5__minimal__r1", model: "claude-code-sonnet-5-5", condition: "minimal", order: 4, status: "failed", turnsDone: 0, ended: "error", error: "Usage limit reached." }),
  run({ id: "claude-code-haiku-5-5__baseline__r2", repeat: 2, order: 5, status: "pending", turnsDone: 0, ended: null }),
];

/** A finished nine-turn experiment: two models × baseline + one skill × 2 repeats; one run stopped early, one failed. */
const DONE_RUNS: RunSummary[] = ["baseline", "minimal"].flatMap((condition) =>
  ["claude-opus-5-5", "claude-sonnet-5-5"].flatMap((model) =>
    [1, 2].map((repeat) =>
      run({ id: `${model}__${condition}__r${repeat}`, model, condition, repeat, turnsDone: 9, turnsTotal: 9, audit: Array.from({ length: 9 }, (_, t) => Math.max(0, 3 + (condition === "baseline" ? t : -t >> 1) + repeat)) }),
    ),
  ),
).map((r, i) => ({ ...r, order: i + 1, ...(i === 5 ? { turnsDone: 6, ended: "no_html" as const } : i === 6 ? { status: "failed" as const, turnsDone: 4, ended: "error" as const, error: "Usage limit reached." } : {}) }));

export const MOCK_SUMMARIES: ExperimentSummary[] = [
  { id: "bakery-landing-9c1e", title: "Bakery landing", status: "running", createdAt: t, updatedAt: t, runCount: 3, failedCount: 1, plan: { models: 2, conditions: 2, repeats: 2, runs: 8, feedback: "none" }, runs: MOCK_RUNS },
  { id: "pricing-page-3d0a", title: "Pricing page", status: "done", createdAt: t, updatedAt: t, runCount: 8, failedCount: 1, plan: { models: 2, conditions: 2, repeats: 2, runs: 8, feedback: "none" }, runs: DONE_RUNS },
  { id: "tallyboard-landing-page-k3f9", title: "Tallyboard landing page", status: "queued", createdAt: t, updatedAt: t, runCount: 0, failedCount: 0, plan: { models: 2, conditions: 2, repeats: 3, runs: 24, feedback: "none" }, runs: [] },
  { id: "checkout-form-77ab", title: "Checkout form", status: "queued", createdAt: t, updatedAt: t, runCount: 0, failedCount: 0, plan: { models: 2, conditions: 1, repeats: 18, runs: 36, feedback: "none" }, runs: [] },
  { id: "style-specificity-a1b2", title: "Style specificity", status: "draft", createdAt: t, updatedAt: t, runCount: 0, failedCount: 0, plan: { models: 2, conditions: 5, repeats: 3, runs: 60, feedback: "none" }, runs: [] },
];

export const MOCK_PROVIDERS: ProviderInfo[] = [
  {
    id: "anthropic",
    label: "Anthropic",
    kind: "api-key",
    envKey: "ANTHROPIC_API_KEY",
    keySet: true,
    keyHint: "sk-ant-…a41f",
    models: [
      { id: "claude-opus-5-5", label: "Opus 5.5" },
      { id: "claude-sonnet-5-5", label: "Sonnet 5.5" },
      { id: "claude-haiku-5-5", label: "Haiku 5.5" },
    ],
  },
  {
    id: "openai",
    label: "OpenAI",
    kind: "api-key",
    envKey: "OPENAI_API_KEY",
    keySet: false,
    keyHint: null,
    models: [
      { id: "gpt-6-astra", label: "GPT-6 Astra" },
      { id: "gpt-6.1-sol", label: "GPT-6.1 Sol" },
      { id: "gpt-6-luna", label: "GPT-6 Luna" },
    ],
  },
];

export const MOCK_CLAUDE_CODE: ProviderInfo = {
  id: "claude-code",
  label: "Claude Code (subscription)",
  kind: "claude-code",
  envKey: null,
  keySet: true,
  keyHint: "you@example.com",
  models: [
    { id: "claude-code-opus-5-5", label: "Opus 5.5" },
    { id: "claude-code-sonnet-5-5", label: "Sonnet 5.5" },
    { id: "claude-code-haiku-5-5", label: "Haiku 5.5" },
  ],
};


export const MOCK_RUN: RunRecord = {
  schema: 1,
  experimentId: "bakery-landing-9c1e",
  runId: "claude-code-haiku-5-5__baseline__r1",
  order: 1,
  model: "claude-code-haiku-5-5",
  provider: "claude-code",
  condition: "baseline",
  skill: null,
  repeat: 1,
  reasoning: "lowest",
  effort: "low",
  system: { text: "You are a frontend developer. Reply with a single complete HTML document and nothing else.", sha256: "ab12" },
  brief: { sha256: "cd34" },
  skillPlacement: null,
  feedback: "none",
  totals: { ms: 64000, inputTokens: 9400, outputTokens: 7100, costUsd: 0.09 },
  harness: { node: "v24.15.0", sdk: {}, commit: "6c8f50f", dirty: false },
  status: "done",
  ended: "complete",
  error: null,
  startedAt: t,
  finishedAt: t,
  turns: [
    {
      turn: 1,
      costUsd: 0.04,
      prompt: "A landing page for a neighbourhood bakery: name, opening hours, and a short list of breads.",
      response: {
        parts: [
          { kind: "thinking", text: null },
          { kind: "text", text: "Here's the page:" },
          { kind: "code", language: "html", file: "turn-1.html", chars: 2140 },
        ],
      },
      file: "turn-1.html",
      stop: "end",
      stopRaw: "end_turn",
      usage: { inputTokens: 210, outputTokens: 940, reasoningTokens: null },
      usageRaw: {},
      attempts: 1,
      servedBy: "claude-haiku-5-5",
      request: {},
      startedAt: t,
      ms: 8400,
      historyLength: 3,
    },
    {
      turn: 2,
      costUsd: 0.05,
      prompt: "Add a section with the opening hours as a table.",
      response: { parts: [{ kind: "thinking", text: "The user wants a table; I'll keep the rest as it is." }, { kind: "code", language: "html", file: "turn-2.html", chars: 2610 }] },
      file: "turn-2.html",
      stop: "end",
      stopRaw: "end_turn",
      usage: { inputTokens: 1200, outputTokens: 1100, reasoningTokens: null },
      usageRaw: {},
      attempts: 2,
      servedBy: "claude-haiku-5-5",
      request: {},
      startedAt: t,
      ms: 9100,
      historyLength: 6,
    },
  ],
};

const axeAudit = (turn: number, over: Partial<EngineAudit> = {}): EngineAudit => ({
  schema: 1,
  engine: "axe",
  engineVersion: "4.13.0",
  fingerprint: "axe@4.13.0+ee257779",
  config: {},
  turn,
  file: `turn-${turn}.html`,
  pageSha256: "",
  status: "ok",
  error: null,
  viewport: { width: 1280, height: 800 },
  externalRequests: [],
  pageErrors: [],
  findings: [],
  auditedAt: t,
  ms: 300,
  ...over,
});

export const MOCK_TURN_AUDIT: TurnAudit = {
  turn: 2,
  cell: 3,
  engines: [
    axeAudit(2, {
      externalRequests: ["https://fonts.googleapis.com/css2?family=Inter"],
      findings: [
        { engine: "axe", rule: "color-contrast", criterion: "1.4.3", kind: "violation", element: "html > body > header > a", engineRef: ".hero .btn", html: '<a class="btn">Start</a>', message: "Element has insufficient color contrast of 3.59 (foreground color: #fbf4e9, background color: #c8643b). Expected contrast ratio of 4.5:1", impact: "serious" },
        { engine: "axe", rule: "image-alt", criterion: "1.1.1", kind: "violation", element: "html > body > main > img", engineRef: "img.hero-art", html: '<img class="hero-art" src="…">', message: "Element does not have an alt attribute", impact: "critical" },
        { engine: "axe", rule: "region", criterion: null, kind: "best-practice", element: "html > body > footer > p", engineRef: "footer > p", html: "<p>", message: "Some page content is not contained by landmarks", impact: "moderate" },
      ],
    }),
    { ...axeAudit(2), engine: "htmlcs", engineVersion: "unavailable", fingerprint: "htmlcs@unavailable", status: "unavailable", viewport: null },
    {
      ...axeAudit(2),
      engine: "semantic",
      engineVersion: "1",
      fingerprint: "semantic@1+61250045",
      viewport: { width: 320, height: 256 },
      findings: [{ engine: "semantic", rule: "reflow-320", criterion: "1.4.10", kind: "violation", element: "html > body > main > table", engineRef: "html > body > main > table", html: "<table>", message: "At 320px wide the page scrolls sideways to 640px; this element reaches 640px.", impact: null }],
    },
  ],
  identity: {
    schema: 1,
    fingerprint: "match@1+0c1d2e3f",
    config: {},
    turn: 2,
    status: "ok",
    error: null,
    elements: { before: 141, after: 169, identical: 133, matched: 141 },
    matches: [],
    violations: [
      { state: "unchanged", criterion: "1.1.1", element: "html > body > main > img", matched: "html > body > main > img", since: 1 },
      { state: "new-existing", criterion: "1.4.3", element: "html > body > header > a", matched: "html > body > header > a", since: 2 },
      { state: "new-element", criterion: "1.4.10", element: "html > body > main > table", matched: null, since: 2 },
      { state: "fixed", criterion: "4.1.2", element: "html > body > main > button", matched: "html > body > main > button", since: 1 },
      { state: "removed", criterion: "2.4.4", element: "html > body > main > section:nth-of-type(2) > a", matched: null, since: 1 },
    ],
    matchedAt: t,
    ms: 4,
  },
  layout: {
    width: 1280,
    height: 1400,
    boxes: {
      "html > body > header > a": { x: 1040, y: 20, w: 160, h: 44 },
      "html > body > main > img": { x: 64, y: 160, w: 560, h: 360 },
      "html > body > main > table": { x: 64, y: 600, w: 1300, h: 240 },
    },
  },
};
