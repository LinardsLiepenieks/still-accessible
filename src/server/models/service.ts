// The model service: the one place the rest of the server asks for a model
// turn or a key check. It resolves a model id to its provider, turns the
// experiment's relative reasoning into that model's API value, reads the key
// from .env on every call, and retries failed requests (identical request,
// same model: never a fallback), counting the attempts.

import type { KeyCheck, ProviderId, Reasoning } from "../../shared/types.ts";
import { catalogOf, effortFor, findModel, keyOf, kindOf } from "../providers.ts";
import { createAnthropicClient } from "./anthropic.ts";
import { createClaudeCodeClient } from "./claude-code.ts";
import { createOpenAIClient } from "./openai.ts";
import { ModelError, type ClientFactory, type History, type Tool, type TurnResult } from "./types.ts";

export const defaultClients: ClientFactory = (provider, apiKey) =>
  provider === "anthropic"
    ? createAnthropicClient(apiKey)
    : provider === "openai"
      ? createOpenAIClient(apiKey)
      : createClaudeCodeClient({ catalog: catalogOf("claude-code").map((m) => m.id) });

export interface TurnInput {
  model: string;
  reasoning: Reasoning;
  system: string;
  history: History;
  prompt: string;
  tool?: Tool;
}

export interface ServiceTurn extends TurnResult {
  provider: ProviderId;
  reasoning: Reasoning;
  /** The effort value sent, or null when Default sent none. */
  effort: string | null;
  /** 1 when the first request succeeded. */
  attempts: number;
}

interface Options {
  envPath: string;
  clients?: ClientFactory;
  /** Attempts per turn, the first included. */
  maxAttempts?: number;
  /** Waits between attempts; replaced in tests. */
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export function createModelService({ envPath, clients = defaultClients, maxAttempts = 4, sleep = wait }: Options) {
  function clientFor(provider: ProviderId) {
    if (kindOf(provider) === "claude-code") return clients(provider, "");
    const key = keyOf(envPath, provider);
    // Never let an SDK fall back to other credentials on this machine.
    if (!key) throw new ModelError("auth", `No API key set for ${provider}.`);
    return clients(provider, key);
  }

  return {
    async checkKey(provider: ProviderId): Promise<KeyCheck> {
      const ours = catalogOf(provider).map((m) => m.id);
      if (kindOf(provider) === "api-key" && !keyOf(envPath, provider)) return { status: "no-key", message: null, models: ours.map((id) => ({ id, available: false })) };
      try {
        const theirs = new Set(await clientFor(provider).listModels());
        return { status: "ok", message: null, models: ours.map((id) => ({ id, available: theirs.has(id) })) };
      } catch (err) {
        const e = err instanceof ModelError ? err : new ModelError("unknown", String(err));
        const status = e.kind === "auth" ? "invalid" : "unreachable";
        const message = e.kind === "auth" ? "The provider rejected this key." : e.kind === "network" ? "Couldn't reach the provider." : e.message;
        return { status, message, models: ours.map((id) => ({ id, available: false })) };
      }
    },

    async generateTurn(input: TurnInput): Promise<ServiceTurn> {
      const found = findModel(input.model);
      if (!found) throw new ModelError("not_found", `${input.model} isn't in the model catalogue.`);
      const { provider, model } = found;
      const effort = effortFor(model, input.reasoning);
      const client = clientFor(provider);

      for (let attempt = 1; ; attempt++) {
        try {
          const turn = await client.generateTurn({
            model: model.sendAs ?? model.id,
            system: input.system,
            history: input.history,
            prompt: input.prompt,
            effort,
            maxOutputTokens: model.maxOutputTokens,
            tool: input.tool,
          });
          return { ...turn, provider, reasoning: input.reasoning, effort, attempts: attempt };
        } catch (err) {
          const e = err instanceof ModelError ? err : new ModelError("unknown", String(err));
          if (!e.retryable || attempt >= maxAttempts) throw e;
          await sleep(2000 * 2 ** (attempt - 1)); // 2 s, 4 s, 8 s
        }
      }
    },
  };
}

export type ModelService = ReturnType<typeof createModelService>;
