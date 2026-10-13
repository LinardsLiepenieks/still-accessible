// Mock data for stories only. Never imported by pages.

import type { ExperimentSummary, ProviderInfo } from "../../../src/shared/types.ts";

const t = "2026-10-13T09:00:00.000Z";

export const MOCK_SUMMARIES: ExperimentSummary[] = [
  { id: "tallyboard-landing-page-k3f9", title: "Tallyboard landing page", status: "queued", createdAt: t, updatedAt: t, runCount: 0, plan: { models: 2, conditions: 2, tools: 2, repeats: 3, runs: 24 } },
  { id: "checkout-form-77ab", title: "Checkout form", status: "queued", createdAt: t, updatedAt: t, runCount: 0, plan: { models: 2, conditions: 1, tools: 1, repeats: 18, runs: 36 } },
  { id: "style-specificity-a1b2", title: "Style specificity", status: "draft", createdAt: t, updatedAt: t, runCount: 0, plan: { models: 2, conditions: 5, tools: 2, repeats: 3, runs: 60 } },
];

export const MOCK_PROVIDERS: ProviderInfo[] = [
  {
    id: "anthropic",
    label: "Anthropic",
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
