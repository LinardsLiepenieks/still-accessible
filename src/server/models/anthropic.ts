// Anthropic Messages API. Streams each turn (outputs up to 128K tokens need
// it) and keeps the response content exactly as it came, thinking blocks
// included, so the next turn replays it unchanged.

import Anthropic from "@anthropic-ai/sdk";
import type { ToolCall } from "../../shared/types.ts";
import { MAX_TOOL_STEPS, toolCallOf, ModelError, type ClientPart, type ModelClient, type StopReason, type TurnRequest, type TurnResult } from "./types.ts";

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

/**
 * Anthropic's reply vocabulary → ours. Shared with the Claude Code client,
 * which gets the same Messages content back. Thinking blocks come back with
 * empty text when the model's reasoning is hidden ("omitted").
 */
export function anthropicParts(content: readonly { type: string; text?: string; thinking?: string }[]): ClientPart[] {
  return content.flatMap((b): ClientPart[] => {
    if (b.type === "thinking") return [{ kind: "thinking", text: b.thinking || null }];
    if (b.type === "redacted_thinking") return [{ kind: "thinking", text: null }];
    if (b.type === "text" && b.text !== undefined) return [{ kind: "text", text: b.text }];
    return [];
  });
}

export function anthropicStop(reason: string | null | undefined): StopReason {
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
      const tools = req.tool ? [{ name: req.tool.name, description: req.tool.description, input_schema: req.tool.inputSchema }] : undefined;
      const request = {
        model: req.model,
        max_tokens: req.maxOutputTokens,
        system: req.system,
        ...(req.effort ? { output_config: { effort: req.effort as Effort } } : {}),
        ...(tools ? { tools } : {}),
      };
      const parts: ClientPart[] = [];
      const toolCalls: ToolCall[] = [];
      const raw: Anthropic.Usage[] = [];
      let usage = { inputTokens: 0, outputTokens: 0, reasoningTokens: null };
      try {
        // Without a tool this is one request. With one, each tool_use is run and answered until the model ends its turn.
        for (let step = 0; ; step++) {
          const last = step === MAX_TOOL_STEPS - 1;
          const message = await client.messages
            .stream({ ...request, ...(tools && last ? { tool_choice: { type: "none" as const } } : {}), messages })
            .finalMessage();
          messages.push({ role: "assistant", content: message.content });
          parts.push(...anthropicParts(message.content));
          raw.push(message.usage);
          // Anthropic reports thinking inside output_tokens, not separately, and cached input outside input_tokens.
          usage = {
            inputTokens: usage.inputTokens + message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0) + (message.usage.cache_creation_input_tokens ?? 0),
            outputTokens: usage.outputTokens + message.usage.output_tokens,
            reasoningTokens: null,
          };
          const uses = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
          if (message.stop_reason !== "tool_use" || !req.tool || uses.length === 0) {
            return {
              history: messages,
              text: parts.flatMap((p) => (p.kind === "text" ? [p.text] : [])).join(""),
              parts,
              stop: anthropicStop(message.stop_reason),
              stopRaw: message.stop_reason ?? "null",
              usage,
              usageRaw: raw.length === 1 ? raw[0] : raw,
              request,
              servedBy: message.model,
              ...(req.tool ? { toolCalls } : {}),
            };
          }
          const results: Anthropic.ToolResultBlockParam[] = [];
          for (const use of uses) {
            const started = Date.now();
            const r = await req.tool.run(use.input);
            toolCalls.push(toolCallOf(step, use.name, use.input, r, Date.now() - started));
            results.push({ type: "tool_result", tool_use_id: use.id, content: r.text, is_error: r.isError });
          }
          messages.push({ role: "user", content: results });
        }
      } catch (err) {
        throw toModelError(err);
      }
    },
  };
}
