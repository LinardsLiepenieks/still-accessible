// Built-in providers and their models. A provider's models are offered only
// when it's ready: an API key set in .env, or Claude Code signed in.

import type { ModelInfo, ProviderId, ProviderInfo, Reasoning } from "../shared/types.ts";
import { maskKey, readEnv } from "./env.ts";
import { claudeCodeAuth } from "./models/claude-code.ts";

/**
 * A model as the harness runs it. "Default" reasoning sends no effort at all,
 * so only the two ends of each model's own scale are listed, as the provider
 * documents them.
 */
export interface CatalogModel extends ModelInfo {
  effort: { lowest: string; highest: string };
  /** The model's documented output limit. Sent where the API requires a value, so our cap never cuts a page short. */
  maxOutputTokens: number;
  /** The name sent to the provider, when it differs from our id (Claude Code's models share the API's names). */
  sendAs?: string;
  /** USD per million tokens, from the provider's price page; unset until checked. Claude Code reports its own cost. */
  price?: { inputPerMTok: number; outputPerMTok: number; source: string };
}

interface Provider {
  id: ProviderId;
  label: string;
  kind: ProviderInfo["kind"];
  envKey: string | null;
  models: CatalogModel[];
}

// Sources, checked 2026-10-13: Anthropic's model and effort docs (Opus 5.5,
// Sonnet 5.5, Haiku 5.5: effort low…max, 128K output) and OpenAI's model
// pages (Astra and 6.1 Sol: low…max; Luna: none…max; all 128K output).
const PROVIDERS: Provider[] = [
  {
    id: "anthropic",
    label: "Anthropic",
    kind: "api-key",
    envKey: "ANTHROPIC_API_KEY",
    models: [
      { id: "claude-opus-5-5", label: "Opus 5.5", effort: { lowest: "low", highest: "max" }, maxOutputTokens: 128_000 },
      { id: "claude-sonnet-5-5", label: "Sonnet 5.5", effort: { lowest: "low", highest: "max" }, maxOutputTokens: 128_000 },
      { id: "claude-haiku-5-5", label: "Haiku 5.5", effort: { lowest: "low", highest: "max" }, maxOutputTokens: 128_000 },
    ],
  },
  {
    id: "openai",
    label: "OpenAI",
    kind: "api-key",
    envKey: "OPENAI_API_KEY",
    models: [
      { id: "gpt-6-astra", label: "GPT-6 Astra", effort: { lowest: "low", highest: "max" }, maxOutputTokens: 128_000 },
      { id: "gpt-6.1-sol", label: "GPT-6.1 Sol", effort: { lowest: "low", highest: "max" }, maxOutputTokens: 128_000 },
      { id: "gpt-6-luna", label: "GPT-6 Luna", effort: { lowest: "none", highest: "max" }, maxOutputTokens: 128_000 },
    ],
  },
  {
    // The same Claude models through the `claude` CLI on a claude.ai subscription. Runs record
    // provider "claude-code", so they never mix with API runs in the data.
    id: "claude-code",
    label: "Claude Code (subscription)",
    kind: "claude-code",
    envKey: null,
    models: [
      { id: "claude-code-opus-5-5", label: "Opus 5.5", sendAs: "claude-opus-5-5", effort: { lowest: "low", highest: "max" }, maxOutputTokens: 128_000 },
      { id: "claude-code-sonnet-5-5", label: "Sonnet 5.5", sendAs: "claude-sonnet-5-5", effort: { lowest: "low", highest: "max" }, maxOutputTokens: 128_000 },
      { id: "claude-code-haiku-5-5", label: "Haiku 5.5", sendAs: "claude-haiku-5-5", effort: { lowest: "low", highest: "max" }, maxOutputTokens: 128_000 },
    ],
  },
];

export function isProvider(id: string): id is ProviderId {
  return PROVIDERS.some((p) => p.id === id);
}

/** The .env variable holding the provider's key; null for Claude Code, which has none. */
export function envKeyOf(id: ProviderId): string | null {
  return PROVIDERS.find((p) => p.id === id)!.envKey;
}

export function kindOf(id: ProviderId): ProviderInfo["kind"] {
  return PROVIDERS.find((p) => p.id === id)!.kind;
}

/** The provider's models as the harness runs them. */
export function catalogOf(id: ProviderId): CatalogModel[] {
  return PROVIDERS.find((p) => p.id === id)!.models;
}

/** Which provider serves a model id, and its catalogue entry. */
export function findModel(id: string): { provider: ProviderId; model: CatalogModel } | null {
  for (const p of PROVIDERS) {
    const model = p.models.find((m) => m.id === id);
    if (model) return { provider: p.id, model };
  }
  return null;
}

/** The effort value a model is sent for a relative reasoning setting; null for Default, which sends none. */
export function effortFor(model: CatalogModel, reasoning: Reasoning): string | null {
  return reasoning === "default" ? null : reasoning === "lowest" ? model.effort.lowest : model.effort.highest;
}

/** The key from .env, read fresh so a hand edit applies straight away. Empty means none. */
export function keyOf(envPath: string, id: ProviderId): string {
  const name = envKeyOf(id);
  return name ? (readEnv(envPath).get(name) ?? "") : "";
}

export function listProviders(envPath: string): ProviderInfo[] {
  const env = readEnv(envPath);
  return PROVIDERS.map((p) => {
    const base = { id: p.id, label: p.label, kind: p.kind, envKey: p.envKey, models: p.models.map((m) => ({ id: m.id, label: m.label })) };
    if (p.kind === "claude-code") {
      const auth = claudeCodeAuth();
      return { ...base, keySet: auth.loggedIn, keyHint: auth.loggedIn ? auth.account : null };
    }
    const key = env.get(p.envKey!) ?? "";
    return { ...base, keySet: key !== "", keyHint: key ? maskKey(key) : null };
  });
}

/** Model ids whose provider has a key, i.e. the ones an experiment can run. */
export function availableModels(envPath: string): Set<string> {
  return new Set(listProviders(envPath).flatMap((p) => (p.keySet ? p.models.map((m) => m.id) : [])));
}
