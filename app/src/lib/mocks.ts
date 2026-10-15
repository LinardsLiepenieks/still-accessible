// Mock data for stories only. Never imported by pages.

import type { ExperimentSummary, ProviderInfo, RunRecord, RunSummary } from "../../../src/shared/types.ts";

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
  run({}),
  run({ id: "claude-code-sonnet-5-5__baseline__r1", model: "claude-code-sonnet-5-5", order: 2, status: "running", turnsDone: 1, ended: null }),
  run({ id: "claude-code-haiku-5-5__minimal__r1", condition: "minimal", order: 3, status: "done", turnsDone: 1, ended: "no_html" }),
  run({ id: "claude-code-sonnet-5-5__minimal__r1", model: "claude-code-sonnet-5-5", condition: "minimal", order: 4, status: "failed", turnsDone: 0, ended: "error", error: "Usage limit reached." }),
  run({ id: "claude-code-haiku-5-5__baseline__r2", repeat: 2, order: 5, status: "pending", turnsDone: 0, ended: null }),
];

/** A finished nine-turn experiment: two models × baseline + one skill × 2 repeats; one run stopped early, one failed. */
const DONE_RUNS: RunSummary[] = ["baseline", "minimal"].flatMap((condition) =>
  ["claude-opus-5-5", "claude-sonnet-5-5"].flatMap((model) =>
    [1, 2].map((repeat) => run({ id: `${model}__${condition}__r${repeat}`, model, condition, repeat, turnsDone: 9, turnsTotal: 9 })),
  ),
).map((r, i) => ({ ...r, order: i + 1, ...(i === 5 ? { turnsDone: 6, ended: "no_html" as const } : i === 6 ? { status: "failed" as const, turnsDone: 4, ended: "error" as const, error: "Usage limit reached." } : {}) }));

export const MOCK_SUMMARIES: ExperimentSummary[] = [
  { id: "bakery-landing-9c1e", title: "Bakery landing", status: "running", createdAt: t, updatedAt: t, runCount: 3, failedCount: 1, plan: { models: 2, conditions: 2, tools: 1, repeats: 2, runs: 8 }, runs: MOCK_RUNS },
  { id: "pricing-page-3d0a", title: "Pricing page", status: "done", createdAt: t, updatedAt: t, runCount: 8, failedCount: 1, plan: { models: 2, conditions: 2, tools: 1, repeats: 2, runs: 8 }, runs: DONE_RUNS },
  { id: "tallyboard-landing-page-k3f9", title: "Tallyboard landing page", status: "queued", createdAt: t, updatedAt: t, runCount: 0, failedCount: 0, plan: { models: 2, conditions: 2, tools: 2, repeats: 3, runs: 24 }, runs: [] },
  { id: "checkout-form-77ab", title: "Checkout form", status: "queued", createdAt: t, updatedAt: t, runCount: 0, failedCount: 0, plan: { models: 2, conditions: 1, tools: 1, repeats: 18, runs: 36 }, runs: [] },
  { id: "style-specificity-a1b2", title: "Style specificity", status: "draft", createdAt: t, updatedAt: t, runCount: 0, failedCount: 0, plan: { models: 2, conditions: 5, tools: 2, repeats: 3, runs: 60 }, runs: [] },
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
  harness: { node: "v24.15.0", sdk: {}, commit: "6c8f50f", dirty: false },
  status: "done",
  ended: "complete",
  error: null,
  startedAt: t,
  finishedAt: t,
  turns: [
    {
      turn: 1,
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
