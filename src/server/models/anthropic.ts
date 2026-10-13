// Anthropic Messages API. Streams each turn (outputs up to 128K tokens need
// it) and keeps the response content exactly as it came, thinking blocks
// included, so the next turn replays it unchanged.

import Anthropic from "@anthropic-ai/sdk";
import { ModelError, type ModelClient, type StopReason, type TurnRequest, type TurnResult } from "./types.ts";

type Effort = NonNullable<NonNullable<Anthropic.MessageCreateParams["output_config"]>["effort"]>;

function toModelError(err: unknown): ModelError {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return new ModelError("auth", err.message, err.status);
  if (err instanceof Anthropic.NotFoundError) return new ModelError("not_found", err.message, err.status);
  if (err instanceof Anthropic.RateLimitError) return new ModelError("rate_limit", err.message, err.status);
  if (err instanceof Anthropic.BadRequestError) return new ModelError("bad_request", err.message, err.status);
  if (err instanceof Anthropic.APIConnectionError) return new ModelError("network", err.message);
  if (err instanceof Anthropic.APIError) return new ModelError(err.status && err.status >= 500 ? "server" : "unknown", err.message, err.status ?? null);
  return new ModelError("unknown", err instanceof Error ? err.message : String(err));
}

function stopOf(reason: string | null): StopReason {
  if (reason === "end_turn") return "end";
  if (reason === "max_tokens") return "max_tokens";
  if (reason === "refusal") return "refusal";
  return "other";
}

export function createAnthropicClient(apiKey: string): ModelClient {
  // Retries happen in the service, where they are counted, so the SDK makes one attempt.
  const client = new Anthropic({ apiKey, maxRetries: 0 });

  return {
    provider: "anthropic",

    async listModels() {
      try {
        const ids: string[] = [];
        for await (const m of client.models.list()) ids.push(m.id);
        return ids;
      } catch (err) {
        throw toModelError(err);
      }
    },

    async generateTurn(req: TurnRequest): Promise<TurnResult> {
      const messages: Anthropic.MessageParam[] = [...(req.history as Anthropic.MessageParam[]), { role: "user", content: req.prompt }];
      const request = {
        model: req.model,
        max_tokens: req.maxOutputTokens,
        system: req.system,
        ...(req.effort ? { output_config: { effort: req.effort as Effort } } : {}),
      };
      try {
        const message = await client.messages.stream({ ...request, messages }).finalMessage();
        return {
          history: [...messages, { role: "assistant", content: message.content }],
          text: message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""),
          stop: stopOf(message.stop_reason),
          stopRaw: message.stop_reason ?? "null",
          // Anthropic reports thinking inside output_tokens, not separately.
          usage: { inputTokens: message.usage.input_tokens, outputTokens: message.usage.output_tokens, reasoningTokens: null },
          usageRaw: message.usage,
          request,
          servedBy: message.model,
        };
      } catch (err) {
        throw toModelError(err);
      }
    },
  };
}
